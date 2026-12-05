import { companyPublishActionSchema, computeCompanyCompletion } from '@internlink/shared';
import { prisma } from '@/lib/db';
import { HttpError, ok, readJson, route } from '@/lib/http';
import { requireRole } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { notifyAllStudents } from '@/lib/notifications';

export const POST = route(async (req) => {
  const s = await requireRole(req, 'COMPANY');
  const body = await readJson(req, companyPublishActionSchema);

  const company = await prisma.company.findUniqueOrThrow({ where: { id: s.companyId! } });
  const completeness = computeCompanyCompletion(company);

  if (body.action === 'SUBMIT_FOR_REVIEW') {
    if (!completeness.isComplete) {
      throw new HttpError(
        400,
        `Complete all required fields before review: ${completeness.missingFields.map((f) => f.label).join(', ')}`,
        'PROFILE_INCOMPLETE',
      );
    }
    const updated = await prisma.company.update({
      where: { id: company.id },
      data: { publicationStatus: 'READY_FOR_REVIEW' },
    });
    await audit(prisma, req, s.userId, 'company.submit_review', 'Company', company.id);
    return ok({ company: updated, completeness });
  }

  if (body.action === 'UNPUBLISH') {
    const updated = await prisma.company.update({
      where: { id: company.id },
      data: { publicationStatus: 'UNPUBLISHED' },
    });
    await audit(prisma, req, s.userId, 'company.unpublish', 'Company', company.id);
    return ok({ company: updated, completeness });
  }

  // PUBLISH action — HR self-review & publish (no admin approval stage)
  if (!completeness.isComplete) {
    throw new HttpError(
      400,
      `Cannot publish yet. Missing required fields: ${completeness.missingFields.map((f) => f.label).join(', ')}`,
      'PROFILE_INCOMPLETE',
    );
  }
  if (!body.confirmedAccurate || !body.termsAccepted) {
    throw new HttpError(
      400,
      'Please confirm all organization details are accurate and accept the platform terms before publishing.',
      'TERMS_REQUIRED',
    );
  }

  const wasPublished = company.publicationStatus === 'PUBLISHED';

  const updated = await prisma.$transaction(async (tx) => {
    const c = await tx.company.update({
      where: { id: company.id },
      data: {
        publicationStatus: 'PUBLISHED',
        verificationStatus: 'VERIFIED',
        termsAccepted: true,
        publishedAt: company.publishedAt ?? new Date(),
      },
    });
    await audit(tx, req, s.userId, 'company.publish', 'Company', c.id, { republish: wasPublished });
    return c;
  });

  // Notify ALL existing registered students so the newly published org is immediately highlighted
  await notifyAllStudents({
    type: 'ORG_PUBLISHED',
    title: wasPublished ? `Updated Organization Profile: ${updated.name}` : `New Organization Published: ${updated.name}`,
    body: `${updated.name} (${updated.industry}) in ${updated.city || updated.region || 'Ghana'} is now published in the Student Organization Directory.`,
    link: `/student/directory?org=${updated.id}`,
  });

  return ok({ company: updated, completeness });
});
