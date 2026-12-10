ALTER TABLE "Company" ADD COLUMN IF NOT EXISTS "signatureUrl" TEXT;
ALTER TABLE "Company" ADD COLUMN IF NOT EXISTS "stampUrl" TEXT;

-- Allow company branding document kinds (safe additive enum extension)
ALTER TYPE "DocumentKind" ADD VALUE IF NOT EXISTS 'COMPANY_SIGNATURE';
ALTER TYPE "DocumentKind" ADD VALUE IF NOT EXISTS 'COMPANY_STAMP';
