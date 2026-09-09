-- QR self-check-in: a patient at the chamber door scans a code and takes their
-- own serial, so a doctor practising without an assistant needs no front desk.
--
-- checkInToken is the ONLY credential on a public, unauthenticated write
-- endpoint, so it is generated from crypto randomness and is rotatable.
-- checkInEnabled defaults to false: possessing a token is not consent, the
-- doctor must switch self-check-in on for that chamber.
ALTER TABLE "Chamber" ADD COLUMN IF NOT EXISTS "checkInToken" TEXT;
ALTER TABLE "Chamber" ADD COLUMN IF NOT EXISTS "checkInEnabled" BOOLEAN NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS "Chamber_checkInToken_key" ON "Chamber"("checkInToken");
