-- Certificate verification (QR) + HR status management (additive, safe)
DO $$ BEGIN
  CREATE TYPE "CertificateStatus" AS ENUM ('VALID', 'REVOKED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE "Certificate" ADD COLUMN IF NOT EXISTS "status" "CertificateStatus" NOT NULL DEFAULT 'VALID';
ALTER TABLE "Certificate" ADD COLUMN IF NOT EXISTS "revokedAt" TIMESTAMP(3);
ALTER TABLE "Certificate" ADD COLUMN IF NOT EXISTS "revokedReason" TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS "Certificate_certificateNo_idx" ON "Certificate"("certificateNo");
