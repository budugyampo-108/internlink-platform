import { registerSchema } from '@internlink/shared';
import { prisma } from '@/lib/db';
import { clientIp, HttpError, readJson, route } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';
import { hashPassword, issueTokens } from '@/lib/auth';
import { sessionResponse } from '@/lib/session-response';
import { audit } from '@/lib/audit';

export const POST = route(async (req) => {
  await rateLimit('register', clientIp(req), 10, 3600);
  const body = await readJson(req, registerSchema);

  if (await prisma.user.findUnique({ where: { email: body.email }, select: { id: true } })) {
    throw new HttpError(409, 'An account with this email already exists', 'CONFLICT');
  }
  if (body.phone && (await prisma.user.findUnique({ where: { phone: body.phone }, select: { id: true } }))) {
    throw new HttpError(409, 'That phone number is already registered to another account', 'CONFLICT');
  }
  const passwordHash = await hashPassword(body.password);

  const { user, companyId } = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: { email: body.email, phone: body.phone ?? null, passwordHash, role: body.role, fullName: body.fullName },
    });
    let companyId: string | undefined;
    if (body.role === 'STUDENT') {
      await tx.studentProfile.create({
        data: {
          userId: user.id,
          studentIdNo: body.studentIdNo || null,
          institution: body.institution,
          program: body.program,
          department: body.department || '',
          level: body.level,
          phone: body.phone || null,
        },
      });
    } else {
      const company = await tx.company.create({
        data: {
          name: body.companyName,
          industry: body.industry,
          officialEmail: body.email,
          hrContactName: body.fullName,
          hrDesignation: body.jobTitle,
          publicationStatus: 'DRAFT',
        },
      });
      await tx.companyMember.create({ data: { userId: user.id, companyId: company.id, jobTitle: body.jobTitle } });
      companyId = company.id;
    }
    await audit(tx, req, user.id, 'user.register', 'User', user.id, { role: body.role });
    return { user, companyId };
  });

  const tokens = await issueTokens(user, companyId);
  return sessionResponse(req, { id: user.id, role: user.role, fullName: user.fullName, email: user.email }, tokens, 201);
});
