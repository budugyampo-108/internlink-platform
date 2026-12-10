import { companyDraftSchema, computeCompanyCompletion, type PublicationStatus } from '@internlink/shared';
import { prisma } from '@/lib/db';
import { ok, readJson, route, HttpError } from '@/lib/http';
import { requireRole } from '@/lib/auth';
import { audit } from '@/lib/audit';

/** Company profile management. Only members of THAT company can read/write it. */
export const GET = route(async (req) => {
  const s = await requireRole(req, 'COMPANY');
  const company = await prisma.company.findUnique({
    where: { id: s.companyId! },
    include: {
      photos: { select: { id: true, url: true } },
      departments: {
        include: {
          vacancies: { orderBy: { createdAt: 'desc' } },
        },
      },
    },
  });
  if (!company) throw new HttpError(404, 'Organization not found', 'NOT_FOUND');
  const completeness = computeCompanyCompletion(company);
  return ok({ company, completeness });
});

export const PUT = route(async (req) => {
  const s = await requireRole(req, 'COMPANY');
  const { photoDocIds, intent, verificationStatus: _vs, ...profile } = await readJson(req, companyDraftSchema);

  const docs = photoDocIds.length
    ? await prisma.document.findMany({ where: { id: { in: photoDocIds }, ownerId: s.userId, kind: 'COMPANY_PHOTO' } })
    : [];
  if (docs.length !== photoDocIds.length) throw new HttpError(400, 'One or more photos are invalid', 'VALIDATION');

  const existing = await prisma.company.findUniqueOrThrow({ where: { id: s.companyId! } });

  const completeness = computeCompanyCompletion({
    ...existing,
    ...profile,
  });

  let nextStatus: PublicationStatus = existing.publicationStatus as PublicationStatus;
  if (existing.publicationStatus === 'PUBLISHED') {
    // If already published and edited, keep published if complete, or flag incomplete if required fields were cleared
    nextStatus = completeness.isComplete ? (intent === 'READY_FOR_REVIEW' ? 'READY_FOR_REVIEW' : 'PUBLISHED') : 'INCOMPLETE';
  } else if (intent === 'DRAFT') {
    nextStatus = completeness.isComplete ? 'READY_FOR_REVIEW' : 'DRAFT';
  } else if (intent === 'READY_FOR_REVIEW') {
    nextStatus = completeness.isComplete ? 'READY_FOR_REVIEW' : 'INCOMPLETE';
  } else {
    nextStatus = completeness.isComplete ? 'READY_FOR_REVIEW' : 'INCOMPLETE';
  }

  const company = await prisma.$transaction(async (tx) => {
    const p: any = profile as any;
    const c = await tx.company.update({
      where: { id: s.companyId! },
      data: {
        ...profile,
        logoUrl: p.logoUrl !== undefined ? (p.logoUrl || null) : existing.logoUrl,
        signatureUrl: p.signatureUrl !== undefined ? (p.signatureUrl || null) : (existing as any).signatureUrl,
        stampUrl: p.stampUrl !== undefined ? (p.stampUrl || null) : (existing as any).stampUrl,
        publicationStatus: nextStatus,
      },
    });
    await tx.companyPhoto.deleteMany({ where: { companyId: c.id } });
    if (docs.length) {
      await tx.companyPhoto.createMany({ data: docs.map((d) => ({ companyId: c.id, documentId: d.id, url: d.url })) });
    }
    await audit(tx, req, s.userId, 'company.update', 'Company', c.id, { publicationStatus: nextStatus });
    return c;
  });

  return ok({ company, completeness: computeCompanyCompletion(company) });
});
