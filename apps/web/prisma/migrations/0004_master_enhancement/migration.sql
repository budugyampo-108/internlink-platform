-- =====================================================================
-- 0004_master_enhancement
-- Non-destructive additive migration for Pentecost University Master
-- Enhancement: Organization Publishing, Student Profiles, Weekly Reports,
-- Attendance, Notifications, Intro Letters, Reviews, and Certificates.
-- =====================================================================

-- 1. Extend existing enums safely
ALTER TYPE "VacancyStatus" ADD VALUE IF NOT EXISTS 'DRAFT';
ALTER TYPE "VacancyStatus" ADD VALUE IF NOT EXISTS 'ARCHIVED';

ALTER TYPE "ApplicationStatus" ADD VALUE IF NOT EXISTS 'DRAFT';

ALTER TYPE "DocumentKind" ADD VALUE IF NOT EXISTS 'ACCEPTANCE_LETTER';
ALTER TYPE "DocumentKind" ADD VALUE IF NOT EXISTS 'COMPANY_LOGO';
ALTER TYPE "DocumentKind" ADD VALUE IF NOT EXISTS 'COMPANY_REG_DOC';
ALTER TYPE "DocumentKind" ADD VALUE IF NOT EXISTS 'WEEKLY_REPORT_ATTACHMENT';
ALTER TYPE "DocumentKind" ADD VALUE IF NOT EXISTS 'PROFILE_PHOTO';
ALTER TYPE "DocumentKind" ADD VALUE IF NOT EXISTS 'ISSUED_INTRO_LETTER';
ALTER TYPE "DocumentKind" ADD VALUE IF NOT EXISTS 'UNI_EVAL_SUBMISSION';
ALTER TYPE "DocumentKind" ADD VALUE IF NOT EXISTS 'CERTIFICATE_PDF';

-- 2. Create new enums
CREATE TYPE "PublicationStatus" AS ENUM ('DRAFT', 'INCOMPLETE', 'READY_FOR_REVIEW', 'PUBLISHED', 'UNPUBLISHED');
CREATE TYPE "WeeklyReportStatus" AS ENUM ('PENDING', 'APPROVED', 'CORRECTIONS_REQUESTED');
CREATE TYPE "AttendanceStatus" AS ENUM ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED');
CREATE TYPE "IntroLetterStatus" AS ENUM ('DRAFT', 'REQUESTED', 'ISSUED');

-- 3. Extend StudentProfile
ALTER TABLE "StudentProfile"
  ADD COLUMN IF NOT EXISTS "studentIdNo" TEXT,
  ADD COLUMN IF NOT EXISTS "department" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "preferredIndustry" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "preferredLocation" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "photoUrl" TEXT;

-- 4. Extend Company (preserving existing records and marking complete ones as PUBLISHED)
ALTER TABLE "Company"
  ADD COLUMN IF NOT EXISTS "logoUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "region" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "city" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "officialEmail" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "hrContactName" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "hrDesignation" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "companySize" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "internshipAreas" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "regDocId" TEXT,
  ADD COLUMN IF NOT EXISTS "publicationStatus" "PublicationStatus" NOT NULL DEFAULT 'DRAFT',
  ADD COLUMN IF NOT EXISTS "termsAccepted" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "publishedAt" TIMESTAMP(3);

UPDATE "Company"
SET "publicationStatus" = 'PUBLISHED',
    "termsAccepted" = true,
    "publishedAt" = COALESCE("publishedAt", NOW())
WHERE "lat" IS NOT NULL AND "lng" IS NOT NULL AND "address" <> '';

CREATE INDEX IF NOT EXISTS "Company_publicationStatus_idx" ON "Company"("publicationStatus");

-- 5. Extend Vacancy
ALTER TABLE "Vacancy"
  ADD COLUMN IF NOT EXISTS "eligiblePrograms" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "duration" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "requirements" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "deadline" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "locationText" TEXT NOT NULL DEFAULT '';

-- 6. Extend Application
ALTER TABLE "Application"
  ADD COLUMN IF NOT EXISTS "acceptanceDocId" TEXT,
  ADD COLUMN IF NOT EXISTS "hrComment" TEXT;

-- 7. New Table: SavedVacancy
CREATE TABLE IF NOT EXISTS "SavedVacancy" (
  "id" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "vacancyId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SavedVacancy_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "SavedVacancy_studentId_vacancyId_key" ON "SavedVacancy"("studentId", "vacancyId");
CREATE INDEX IF NOT EXISTS "SavedVacancy_studentId_idx" ON "SavedVacancy"("studentId");
ALTER TABLE "SavedVacancy" ADD CONSTRAINT "SavedVacancy_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SavedVacancy" ADD CONSTRAINT "SavedVacancy_vacancyId_fkey" FOREIGN KEY ("vacancyId") REFERENCES "Vacancy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 8. New Table: IntroLetterRequest
CREATE TABLE IF NOT EXISTS "IntroLetterRequest" (
  "id" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "targetCompany" TEXT NOT NULL,
  "targetDepartment" TEXT NOT NULL DEFAULT '',
  "targetAddress" TEXT NOT NULL DEFAULT '',
  "purpose" TEXT NOT NULL DEFAULT 'Industrial Attachment / Internship',
  "duration" TEXT NOT NULL DEFAULT '8–12 Weeks',
  "status" "IntroLetterStatus" NOT NULL DEFAULT 'DRAFT',
  "issuedDocId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "IntroLetterRequest_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "IntroLetterRequest_studentId_createdAt_idx" ON "IntroLetterRequest"("studentId", "createdAt");
ALTER TABLE "IntroLetterRequest" ADD CONSTRAINT "IntroLetterRequest_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 9. New Table: EvaluationSubmission (Stage 6 university portal submission, keeps Evaluation table locked)
CREATE TABLE IF NOT EXISTS "EvaluationSubmission" (
  "id" TEXT NOT NULL,
  "evaluationId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "submissionDocId" TEXT NOT NULL,
  "notes" TEXT NOT NULL DEFAULT '',
  "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EvaluationSubmission_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "EvaluationSubmission_evaluationId_key" ON "EvaluationSubmission"("evaluationId");
CREATE INDEX IF NOT EXISTS "EvaluationSubmission_studentId_idx" ON "EvaluationSubmission"("studentId");
ALTER TABLE "EvaluationSubmission" ADD CONSTRAINT "EvaluationSubmission_evaluationId_fkey" FOREIGN KEY ("evaluationId") REFERENCES "Evaluation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EvaluationSubmission" ADD CONSTRAINT "EvaluationSubmission_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 10. New Table: WeeklyReport
CREATE TABLE IF NOT EXISTS "WeeklyReport" (
  "id" TEXT NOT NULL,
  "applicationId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "weekNumber" INTEGER NOT NULL,
  "periodStart" TIMESTAMP(3) NOT NULL,
  "periodEnd" TIMESTAMP(3) NOT NULL,
  "activities" TEXT NOT NULL,
  "skillsAcquired" TEXT NOT NULL DEFAULT '',
  "challenges" TEXT NOT NULL DEFAULT '',
  "lessonsLearned" TEXT NOT NULL DEFAULT '',
  "comments" TEXT NOT NULL DEFAULT '',
  "attachmentDocId" TEXT,
  "status" "WeeklyReportStatus" NOT NULL DEFAULT 'PENDING',
  "hrRemarks" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "WeeklyReport_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "WeeklyReport_applicationId_weekNumber_key" ON "WeeklyReport"("applicationId", "weekNumber");
CREATE INDEX IF NOT EXISTS "WeeklyReport_studentId_createdAt_idx" ON "WeeklyReport"("studentId", "createdAt");
ALTER TABLE "WeeklyReport" ADD CONSTRAINT "WeeklyReport_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WeeklyReport" ADD CONSTRAINT "WeeklyReport_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 11. New Table: AttendanceRecord
CREATE TABLE IF NOT EXISTS "AttendanceRecord" (
  "id" TEXT NOT NULL,
  "applicationId" TEXT NOT NULL,
  "recordedById" TEXT NOT NULL,
  "date" TIMESTAMP(3) NOT NULL,
  "checkIn" TEXT NOT NULL DEFAULT '',
  "checkOut" TEXT NOT NULL DEFAULT '',
  "status" "AttendanceStatus" NOT NULL,
  "remarks" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AttendanceRecord_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "AttendanceRecord_applicationId_date_key" ON "AttendanceRecord"("applicationId", "date");
CREATE INDEX IF NOT EXISTS "AttendanceRecord_applicationId_date_idx" ON "AttendanceRecord"("applicationId", "date");
ALTER TABLE "AttendanceRecord" ADD CONSTRAINT "AttendanceRecord_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 12. New Table: Notification
CREATE TABLE IF NOT EXISTS "Notification" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "link" TEXT NOT NULL DEFAULT '',
  "isRead" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "Notification_userId_isRead_createdAt_idx" ON "Notification"("userId", "isRead", "createdAt");
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 13. New Table: InternshipReview
CREATE TABLE IF NOT EXISTS "InternshipReview" (
  "id" TEXT NOT NULL,
  "applicationId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "learningRating" INTEGER NOT NULL,
  "environmentRating" INTEGER NOT NULL,
  "supervisionRating" INTEGER NOT NULL,
  "developmentRating" INTEGER NOT NULL,
  "overallRating" INTEGER NOT NULL,
  "comment" TEXT NOT NULL DEFAULT '',
  "hrFeedback" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "InternshipReview_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "InternshipReview_applicationId_key" ON "InternshipReview"("applicationId");
CREATE INDEX IF NOT EXISTS "InternshipReview_companyId_idx" ON "InternshipReview"("companyId");
ALTER TABLE "InternshipReview" ADD CONSTRAINT "InternshipReview_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InternshipReview" ADD CONSTRAINT "InternshipReview_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InternshipReview" ADD CONSTRAINT "InternshipReview_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 14. New Table: Certificate
CREATE TABLE IF NOT EXISTS "Certificate" (
  "id" TEXT NOT NULL,
  "applicationId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "certificateNo" TEXT NOT NULL,
  "duration" TEXT NOT NULL,
  "completionDate" TIMESTAMP(3) NOT NULL,
  "issuedByName" TEXT NOT NULL,
  "remarks" TEXT NOT NULL DEFAULT '',
  "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Certificate_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "Certificate_applicationId_key" ON "Certificate"("applicationId");
CREATE UNIQUE INDEX IF NOT EXISTS "Certificate_certificateNo_key" ON "Certificate"("certificateNo");
CREATE INDEX IF NOT EXISTS "Certificate_studentId_idx" ON "Certificate"("studentId");
ALTER TABLE "Certificate" ADD CONSTRAINT "Certificate_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Certificate" ADD CONSTRAINT "Certificate_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Certificate" ADD CONSTRAINT "Certificate_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
