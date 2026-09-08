-- Security: plaintext passwords must never be persisted.
-- The bcrypt hash in "passwordHash" remains the only credential material stored.
-- Operators who need to give a user a password now set one via
-- POST /platform/users/:id/reset-password, which returns nothing readable later.
ALTER TABLE "User" DROP COLUMN IF EXISTS "passwordPlain";
