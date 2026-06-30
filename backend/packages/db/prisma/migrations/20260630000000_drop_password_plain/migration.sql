-- Security: remove plaintext password storage (CVE remediation)
-- Plaintext passwords should never be stored. Only bcrypt hashes are kept.
ALTER TABLE "User" DROP COLUMN IF EXISTS "passwordPlain";
