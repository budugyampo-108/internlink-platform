import { attendanceCreateSchema } from '@internlink/shared';
import { prisma } from '@/lib/db';
import { HttpError, ok, readJson, route } from '@/lib/http';
import { requireRole, requireSession } from '@/lib/auth';
import { loadParticipantApplication } from '@/lib/access';
import { audit } from '@/lib/audit';
import { createNotification } from '@/lib/notifications';

/** Attendance tracking (date, check-in/out times, status, remarks). Strictly NO GPS tracking. */
export const GET = route(async (req) => {
  const s = await requireSession(req);
  const applicationId = req.nextUrl.searchParams.get('applicationId') || undefined;

  const where =
    s.role === 'STUDENT'
      ? { application: { studentId: s.userId }, ...(applicationId ? { applicationId } : {}) }
      : { application: { vacancy: { companyId: s.companyId! } }, ...(applicationId ? { applicationId } : {}) };

  const records = await prisma.attendanceRecord.findMany({
    where,
    orderBy: { date: 'desc' },
    include: {
      application: {
        select: {
          id: true,
          student: { select: { fullName: true, student: { select: { studentIdNo: true, program: true } } } },
          vacancy: { select: { title: true, company: { select: { name: true } } } },
        },
      },
    },
  });

  const summary = {
    total: records.length,
    present: records.filter((r) => r.status === 'PRESENT').length,
    late: records.filter((r) => r.status === 'LATE').length,
    absent: records.filter((r) => r.status === 'ABSENT').length,
    excused: records.filter((r) => r.status === 'EXCUSED').length,
  };

  return ok({ records, summary });
});

export const POST = route(async (req) => {
  const s = await requireRole(req, 'COMPANY');
  const body = await readJson(req, attendanceCreateSchema);
  const app = await loadParticipantApplication(body.applicationId, s);

  if (app.status !== 'ACCEPTED' && app.status !== 'COMPLETED') {
    throw new HttpError(409, 'Attendance can only be recorded for accepted or completed interns', 'NOT_ACCEPTED');
  }

  // Normalize date to UTC midnight so daily records deduplicate cleanly
  const normalizedDate = new Date(Date.UTC(body.date.getUTCFullYear(), body.date.getUTCMonth(), body.date.getUTCDate()));

  const record = await prisma.$transaction(async (tx) => {
    const rec = await tx.attendanceRecord.upsert({
      where: { applicationId_date: { applicationId: app.id, date: normalizedDate } },
      update: {
        checkIn: body.checkIn,
        checkOut: body.checkOut,
        status: body.status,
        remarks: body.remarks,
        recordedById: s.userId,
      },
      create: {
        applicationId: app.id,
        recordedById: s.userId,
        date: normalizedDate,
        checkIn: body.checkIn,
        checkOut: body.checkOut,
        status: body.status,
        remarks: body.remarks,
      },
    });
    await audit(tx, req, s.userId, 'attendance.record', 'AttendanceRecord', rec.id, { status: rec.status });
    return rec;
  });

  await createNotification({
    userId: app.studentId,
    type: 'ATTENDANCE_RECORDED',
    title: `Attendance Recorded (${body.status})`,
    body: `${app.vacancy.company.name} marked your attendance for ${normalizedDate.toISOString().slice(0, 10)} as ${body.status}.`,
    link: '/student/attendance',
  });

  return ok({ record }, 201);
});
