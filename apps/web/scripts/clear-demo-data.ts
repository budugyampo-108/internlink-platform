/**
 * Clears demo/seeded data from the database.
 * - Removes known demo users (student@demo.test, hr@demo.test) and all related records.
 * - Removes the seeded demo company "Accra Digital Labs" and its related records.
 *
 * Usage:
 *   cd apps/web
 *   npx tsx --env-file=.env scripts/clear-demo-data.ts
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const DEMO_EMAILS = ['student@demo.test', 'hr@demo.test', 'demo@student.test', 'demo@company.test'];
const DEMO_COMPANY_NAMES = ['Accra Digital Labs'];

async function main() {
  const demoUsers = await prisma.user.findMany({
    where: { email: { in: DEMO_EMAILS } },
    select: { id: true, email: true, role: true },
  });
  const demoCompanies = await prisma.company.findMany({
    where: { name: { in: DEMO_COMPANY_NAMES } },
    select: { id: true, name: true },
  });

  console.log('Demo users found:', demoUsers);
  console.log('Demo companies found:', demoCompanies);

  const userIds = demoUsers.map((u) => u.id);
  const companyIds = demoCompanies.map((c) => c.id);

  // Delete companies (cascades handle company-side relations in schema where configured)
  for (const companyId of companyIds) {
    // Remove applications tied to company vacancies first (they reference users/documents too)
    const vacancies = await prisma.vacancy.findMany({ where: { companyId }, select: { id: true } });
    const vacancyIds = vacancies.map((v) => v.id);
    const apps = await prisma.application.findMany({ where: { vacancyId: { in: vacancyIds } }, select: { id: true } });
    const appIds = apps.map((a) => a.id);

    await prisma.message.deleteMany({ where: { applicationId: { in: appIds } } });
    await prisma.weeklyReport.deleteMany({ where: { applicationId: { in: appIds } } });
    await prisma.attendanceRecord.deleteMany({ where: { applicationId: { in: appIds } } });
    await prisma.evaluation.deleteMany({ where: { applicationId: { in: appIds } } });
    await prisma.internshipReview.deleteMany({ where: { applicationId: { in: appIds } } });
    await prisma.certificate.deleteMany({ where: { applicationId: { in: appIds } } });
    await prisma.application.deleteMany({ where: { id: { in: appIds } } });
    await prisma.savedVacancy.deleteMany({ where: { vacancyId: { in: vacancyIds } } });
    await prisma.vacancy.deleteMany({ where: { id: { in: vacancyIds } } });
    await prisma.department.deleteMany({ where: { companyId } });
    await prisma.companyPhoto.deleteMany({ where: { companyId } });
    await prisma.companyMember.deleteMany({ where: { companyId } });
    await prisma.company.deleteMany({ where: { id: companyId } });
  }

  // Delete demo users and their owned records
  for (const userId of userIds) {
    const apps = await prisma.application.findMany({ where: { studentId: userId }, select: { id: true } });
    const appIds = apps.map((a) => a.id);

    await prisma.message.deleteMany({ where: { OR: [{ senderId: userId }, { applicationId: { in: appIds } }] } });
    await prisma.weeklyReport.deleteMany({ where: { OR: [{ studentId: userId }, { applicationId: { in: appIds } }] } });
    await prisma.attendanceRecord.deleteMany({ where: { applicationId: { in: appIds } } });
    await prisma.evaluation.deleteMany({ where: { applicationId: { in: appIds } } });
    await prisma.internshipReview.deleteMany({ where: { OR: [{ studentId: userId }, { applicationId: { in: appIds } }] } });
    await prisma.certificate.deleteMany({ where: { OR: [{ studentId: userId }, { applicationId: { in: appIds } }] } });
    await prisma.application.deleteMany({ where: { id: { in: appIds } } });
    await prisma.savedVacancy.deleteMany({ where: { studentId: userId } });
    await prisma.notification.deleteMany({ where: { userId } });
    await prisma.passwordResetToken.deleteMany({ where: { userId } });
    await prisma.auditLog.deleteMany({ where: { actorId: userId } });
    await prisma.document.deleteMany({ where: { ownerId: userId } });
    await prisma.studentProfile.deleteMany({ where: { userId } });
    await prisma.companyMember.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
  }

  console.log('Demo data clear complete.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
