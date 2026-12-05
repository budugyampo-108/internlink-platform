-- Add a private account-recovery phone so the forgot-password flow can deliver
-- a one-time code by SMS when email delivery is unavailable.
ALTER TABLE "User" ADD COLUMN "phone" TEXT;

-- Backfill from the student profile phone (normalised to E.164 where possible).
WITH normalised AS (
  SELECT
    s."userId",
    CASE
      WHEN cleaned ~ '^0[0-9]{9}$' THEN '+233' || substr(cleaned, 2)
      WHEN cleaned ~ '^233[0-9]{9}$' THEN '+' || cleaned
      WHEN cleaned ~ '^[1-9][0-9]{7,14}$' THEN '+' || cleaned
      WHEN cleaned ~ '^\+[1-9][0-9]{7,14}$' THEN cleaned
    END AS phone
  FROM (
    SELECT "userId", regexp_replace(coalesce(phone, ''), '[^0-9+]', '', 'g') AS cleaned
    FROM "StudentProfile"
  ) s
),
deduped AS (
  SELECT DISTINCT ON (phone) "userId", phone
  FROM normalised
  WHERE phone IS NOT NULL
  ORDER BY phone, "userId"
)
UPDATE "User" u
SET "phone" = d.phone
FROM deduped d
WHERE u.id = d."userId" AND u."phone" IS NULL;

-- Backfill company (HR) accounts from their organisation's contact phone.
WITH normalised AS (
  SELECT
    s."userId",
    CASE
      WHEN cleaned ~ '^0[0-9]{9}$' THEN '+233' || substr(cleaned, 2)
      WHEN cleaned ~ '^233[0-9]{9}$' THEN '+' || cleaned
      WHEN cleaned ~ '^[1-9][0-9]{7,14}$' THEN '+' || cleaned
      WHEN cleaned ~ '^\+[1-9][0-9]{7,14}$' THEN cleaned
    END AS phone
  FROM (
    SELECT cm."userId", regexp_replace(coalesce(c.phone, ''), '[^0-9+]', '', 'g') AS cleaned
    FROM "CompanyMember" cm
    JOIN "Company" c ON c.id = cm."companyId"
  ) s
),
deduped AS (
  SELECT DISTINCT ON (phone) "userId", phone
  FROM normalised
  WHERE phone IS NOT NULL
  ORDER BY phone, "userId"
)
UPDATE "User" u
SET "phone" = d.phone
FROM deduped d
WHERE u.id = d."userId"
  AND u."phone" IS NULL
  AND NOT EXISTS (SELECT 1 FROM "User" other WHERE other."phone" = d.phone);

CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");
