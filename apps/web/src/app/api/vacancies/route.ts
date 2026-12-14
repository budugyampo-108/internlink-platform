import { Prisma } from '@prisma/client';
import { vacancySchema, vacancySearchSchema } from '@internlink/shared';
import { prisma } from '@/lib/db';
import { HttpError, ok, readJson, route } from '@/lib/http';
import { requireRole, requireSession } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { notifyAllStudents } from '@/lib/notifications';

type Row = {
  id: string;
  title: string;
  description: string;
  requiredSkills: string[];
  eligiblePrograms: string[];
  duration: string;
  requirements: string;
  deadline: Date | null;
  locationText: string;
  slots: number;
  slotsFilled: number;
  availableFrom: Date;
  availableTo: Date;
  departmentName: string;
  companyId: string;
  companyName: string;
  companyLogoUrl: string | null;
  companyIndustry: string;
  address: string;
  city: string;
  region: string;
  digitalAddress: string;
  lat: number | null;
  lng: number | null;
  distanceKm: number | null;
};

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

/**
 * Shared published internship opportunities search.
 * Only returns OPEN, non-expired vacancies belonging to PUBLISHED organizations.
 */
export const GET = route(async (req) => {
  await requireSession(req);
  const p = vacancySearchSchema.parse(Object.fromEntries(req.nextUrl.searchParams));
  const hasPoint = p.lat !== undefined && p.lng !== undefined;

  const dist = hasPoint
    ? Prisma.sql`CASE WHEN c.lat IS NOT NULL AND c.lng IS NOT NULL THEN
        (6371 * acos(LEAST(1, GREATEST(-1,
          cos(radians(${p.lat}::float8)) * cos(radians(c.lat)) * cos(radians(c.lng) - radians(${p.lng}::float8))
          + sin(radians(${p.lat}::float8)) * sin(radians(c.lat))))))
        ELSE NULL::float8 END`
    : Prisma.sql`NULL::float8`;

  const filters: Prisma.Sql[] = [];
  if (hasPoint) filters.push(Prisma.sql`AND (c.lat IS NULL OR ${dist} <= ${p.radiusKm}::float8)`);
  if (p.q) {
    const like = `%${escapeLike(p.q)}%`;
    filters.push(
      Prisma.sql`AND (v.title ILIKE ${like} OR d.name ILIKE ${like} OR c.name ILIKE ${like} OR v."locationText" ILIKE ${like} OR c.city ILIKE ${like} OR c.region ILIKE ${like})`,
    );
  }
  if (p.department) filters.push(Prisma.sql`AND d.name ILIKE ${`%${escapeLike(p.department)}%`}`);
  if (p.industry && p.industry !== 'ALL') filters.push(Prisma.sql`AND c.industry ILIKE ${`%${escapeLike(p.industry)}%`}`);
  if (p.region && p.region !== 'ALL') filters.push(Prisma.sql`AND c.region ILIKE ${`%${escapeLike(p.region)}%`}`);
  if (p.city) {
    const cityLike = `%${escapeLike(p.city)}%`;
    filters.push(Prisma.sql`AND (c.city ILIKE ${cityLike} OR v."locationText" ILIKE ${cityLike} OR c.address ILIKE ${cityLike})`);
  }
  if (p.program) {
    const progLike = `%${escapeLike(p.program)}%`;
    filters.push(
      Prisma.sql`AND (v.title ILIKE ${progLike} OR d.name ILIKE ${progLike} OR EXISTS (SELECT 1 FROM unnest(v."eligiblePrograms") ep WHERE ep ILIKE ${progLike}))`,
    );
  }
  if (p.skills.length) filters.push(Prisma.sql`AND v."requiredSkills" && ${p.skills}::text[]`);

  const rows = await prisma.$queryRaw<Row[]>(Prisma.sql`
    SELECT v.id, v.title, v.description, v."requiredSkills", v."eligiblePrograms",
           v.duration, v.requirements, v.deadline, v."locationText",
           v.slots, v."slotsFilled", v."availableFrom", v."availableTo",
           d.name AS "departmentName", c.id AS "companyId", c.name AS "companyName",
           c."logoUrl" AS "companyLogoUrl", c.industry AS "companyIndustry",
           c.address, c.city, c.region, c."digitalAddress", c.lat, c.lng,
           ${dist} AS "distanceKm"
    FROM "Vacancy" v
    JOIN "Company" c ON c.id = v."companyId"
    JOIN "Department" d ON d.id = v."departmentId"
    WHERE v.status = 'OPEN'
      AND v."slotsFilled" < v.slots
      AND (v.deadline IS NULL OR v.deadline >= NOW())
      AND c."publicationStatus" = 'PUBLISHED'
      AND (c."verificationStatus" = 'VERIFIED' OR c."verificationStatus" IS NULL)
    ${filters.length ? Prisma.join(filters, ' ') : Prisma.empty}
    ORDER BY ${hasPoint ? Prisma.sql`"distanceKm" ASC NULLS LAST` : Prisma.sql`v."createdAt" DESC`}
    LIMIT ${p.limit}
  `);

  return ok({
    vacancies: rows.map((r) => ({
      ...r,
      slotsLeft: r.slots - r.slotsFilled,
      distanceKm: r.distanceKm === null ? null : Math.round(r.distanceKm * 10) / 10,
    })),
  });
});

export const POST = route(async (req) => {
  const s = await requireRole(req, 'COMPANY');
  const body = await readJson(req, vacancySchema);

  const company = await prisma.company.findUniqueOrThrow({ where: { id: s.companyId! } });
  const { computeCompanyCompletion } = await import('@internlink/shared');
  const completeness = computeCompanyCompletion(company);
  if (body.status === 'OPEN' && !completeness.isComplete) {
    throw new HttpError(
      409,
      `Complete your organization profile before publishing internships. Missing: ${completeness.missingFields.map((f) => f.label).join(', ')}`,
      'PROFILE_INCOMPLETE',
    );
  }

  const vacancy = await prisma.$transaction(async (tx) => {
    const dept = await tx.department.findFirst({ where: { id: body.departmentId, companyId: company.id } });
    if (!dept) throw new HttpError(404, 'Department not found', 'NOT_FOUND');

    const used = await tx.vacancy.aggregate({
      where: { departmentId: dept.id, status: 'OPEN' },
      _sum: { slots: true },
    });
    if (body.status === 'OPEN' && (used._sum.slots ?? 0) + body.slots > dept.totalSlots) {
      throw new HttpError(409, `This department only has ${dept.totalSlots} slots in total`, 'SLOT_LIMIT');
    }
    const v = await tx.vacancy.create({
      data: {
        ...body,
        companyId: company.id,
        locationText: body.locationText || [company.city, company.region].filter(Boolean).join(', ') || company.address,
        requiredSkills: body.requiredSkills.length ? body.requiredSkills : dept.requiredSkills,
      },
    });
    await audit(tx, req, s.userId, 'vacancy.create', 'Vacancy', v.id, { slots: v.slots, status: v.status });
    return v;
  });

  if (vacancy.status === 'OPEN' && company.publicationStatus === 'PUBLISHED') {
    await notifyAllStudents({
      type: 'VACANCY_PUBLISHED',
      title: `New Internship: ${vacancy.title}`,
      body: `${company.name} posted ${vacancy.slots} slot(s) for ${vacancy.title}.`,
      link: `/student/apply/${vacancy.id}`,
    });
  }

  return ok({ vacancy }, 201);
});
