import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { ok, route } from '@/lib/http';
import { requireSession } from '@/lib/auth';

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

type OrgRow = {
  id: string;
  name: string;
  logoUrl: string | null;
  overview: string;
  industry: string;
  culture: string;
  address: string;
  region: string;
  city: string;
  digitalAddress: string;
  officialEmail: string;
  phone: string;
  website: string | null;
  companySize: string;
  internshipAreas: string[];
  hrContactName: string;
  hrDesignation: string;
  lat: number | null;
  lng: number | null;
  verificationStatus: string;
  publicationStatus: string;
  publishedAt: Date | null;
  distanceKm: number | null;
};

/**
 * Shared Organization Directory & Map endpoint.
 * Strictly returns organizations with publicationStatus = 'PUBLISHED'.
 */
export const GET = route(async (req) => {
  await requireSession(req);

  const searchParams = req.nextUrl.searchParams;
  const latStr = searchParams.get('lat');
  const lngStr = searchParams.get('lng');
  const radiusKm = Math.min(Math.max(Number(searchParams.get('radiusKm') || 200), 5), 1000);
  const q = searchParams.get('q')?.trim() || '';
  const industry = searchParams.get('industry')?.trim() || '';
  const region = searchParams.get('region')?.trim() || '';
  const city = searchParams.get('city')?.trim() || '';
  const program = searchParams.get('program')?.trim() || '';
  const mapOnly = searchParams.get('mapOnly') === 'true';
  const orgId = searchParams.get('orgId')?.trim() || '';

  const hasPoint = latStr !== null && lngStr !== null && !isNaN(Number(latStr)) && !isNaN(Number(lngStr));
  const lat = hasPoint ? Number(latStr) : 0;
  const lng = hasPoint ? Number(lngStr) : 0;

  const dist = hasPoint
    ? Prisma.sql`CASE WHEN c.lat IS NOT NULL AND c.lng IS NOT NULL THEN
        (6371 * acos(LEAST(1, GREATEST(-1,
          cos(radians(${lat}::float8)) * cos(radians(c.lat)) * cos(radians(c.lng) - radians(${lng}::float8))
          + sin(radians(${lat}::float8)) * sin(radians(c.lat))))))
        ELSE NULL::float8 END`
    : Prisma.sql`NULL::float8`;

  const filters: Prisma.Sql[] = [];
  if (orgId) {
    filters.push(Prisma.sql`AND c.id = ${orgId}`);
  }
  if (mapOnly) {
    filters.push(Prisma.sql`AND c.lat IS NOT NULL AND c.lng IS NOT NULL`);
  }
  if (hasPoint) {
    filters.push(Prisma.sql`AND (c.lat IS NULL OR ${dist} <= ${radiusKm}::float8)`);
  }
  if (q) {
    const like = `%${escapeLike(q)}%`;
    filters.push(
      Prisma.sql`AND (c.name ILIKE ${like} OR c.address ILIKE ${like} OR c.city ILIKE ${like} OR c.region ILIKE ${like} OR c.industry ILIKE ${like} OR c."digitalAddress" ILIKE ${like})`,
    );
  }
  if (industry && industry !== 'ALL') {
    filters.push(Prisma.sql`AND c.industry ILIKE ${`%${escapeLike(industry)}%`}`);
  }
  if (region && region !== 'ALL') {
    filters.push(Prisma.sql`AND c.region ILIKE ${`%${escapeLike(region)}%`}`);
  }
  if (city) {
    filters.push(Prisma.sql`AND (c.city ILIKE ${`%${escapeLike(city)}%`} OR c.address ILIKE ${`%${escapeLike(city)}%`})`);
  }

  const organizations = await prisma.$queryRaw<OrgRow[]>(Prisma.sql`
    SELECT c.id, c.name, c."logoUrl", c.overview, c.industry, c.culture,
           c.address, c.region, c.city, c."digitalAddress", c."officialEmail",
           c.phone, c.website, c."companySize", c."internshipAreas",
           c."hrContactName", c."hrDesignation",
           c.lat, c.lng, c."verificationStatus", c."publicationStatus"::text AS "publicationStatus",
           c."publishedAt", ${dist} AS "distanceKm"
    FROM "Company" c
    WHERE c."publicationStatus" = 'PUBLISHED'
      AND (c."verificationStatus" = 'VERIFIED' OR c."verificationStatus" IS NULL)
    ${filters.length ? Prisma.join(filters, ' ') : Prisma.empty}
    ORDER BY ${hasPoint ? Prisma.sql`"distanceKm" ASC NULLS LAST` : Prisma.sql`c."publishedAt" DESC NULLS LAST, c.name ASC`}
    LIMIT 100
  `);

  const orgIds = organizations.map((o) => o.id);
  const now = new Date();
  const [vacancies, reviewStats] = orgIds.length
    ? await Promise.all([
        prisma.vacancy.findMany({
          where: {
            companyId: { in: orgIds },
            status: 'OPEN',
            slotsFilled: { lt: prisma.vacancy.fields.slots },
            OR: [{ deadline: null }, { deadline: { gte: now } }],
          },
          include: { department: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.internshipReview.groupBy({
          by: ['companyId'],
          where: { companyId: { in: orgIds } },
          _avg: { overallRating: true },
          _count: { id: true },
        }),
      ])
    : [[], []];

  const vacanciesByOrg = new Map<string, typeof vacancies>();
  for (const v of vacancies) {
    if (program) {
      const pLower = program.toLowerCase();
      const matchProg =
        v.eligiblePrograms.some((ep) => ep.toLowerCase().includes(pLower)) ||
        v.title.toLowerCase().includes(pLower) ||
        v.department.name.toLowerCase().includes(pLower);
      if (!matchProg) continue;
    }
    const list = vacanciesByOrg.get(v.companyId) || [];
    list.push(v);
    vacanciesByOrg.set(v.companyId, list);
  }

  const reviewMap = new Map(
    reviewStats.map((r) => [
      r.companyId,
      { avgRating: r._avg.overallRating ? Math.round(r._avg.overallRating * 10) / 10 : null, reviewCount: r._count.id },
    ]),
  );

  // Distinct categories and regions for filter dropdowns from all PUBLISHED orgs
  const allPublished = await prisma.company.findMany({
    where: { publicationStatus: 'PUBLISHED' },
    select: { industry: true, region: true },
  });
  const categories = Array.from(new Set(allPublished.map((i) => i.industry.trim()).filter(Boolean))).sort();
  const regions = Array.from(new Set(allPublished.map((i) => i.region.trim()).filter(Boolean))).sort();

  const mappedOrgs = organizations
    .filter((o) => !program || (vacanciesByOrg.get(o.id)?.length ?? 0) > 0)
    .map((o) => {
      const orgVacancies = vacanciesByOrg.get(o.id) || [];
      const totalSlots = orgVacancies.reduce((acc, v) => acc + (v.slots - v.slotsFilled), 0);
      const rev = reviewMap.get(o.id);
      return {
        ...o,
        distanceKm: o.distanceKm === null ? null : Math.round(o.distanceKm * 10) / 10,
        totalSlotsAvailable: totalSlots,
        avgRating: rev?.avgRating ?? null,
        reviewCount: rev?.reviewCount ?? 0,
        vacancies: orgVacancies.map((v) => ({
          id: v.id,
          title: v.title,
          description: v.description,
          departmentName: v.department.name,
          slotsLeft: v.slots - v.slotsFilled,
          requiredSkills: v.requiredSkills,
          eligiblePrograms: v.eligiblePrograms,
          duration: v.duration,
          requirements: v.requirements,
          deadline: v.deadline,
          locationText: v.locationText,
          availableFrom: v.availableFrom,
          availableTo: v.availableTo,
        })),
      };
    });

  return ok({
    organizations: mappedOrgs,
    categories,
    regions,
  });
});
