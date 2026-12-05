-- Persist whether the user chose "Remember me" so silent token rotation keeps the same cookie lifetime.
ALTER TABLE "RefreshToken" ADD COLUMN "remember" BOOLEAN NOT NULL DEFAULT true;
