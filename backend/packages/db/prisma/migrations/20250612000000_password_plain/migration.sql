-- Store readable password for backend console visibility (internal ops only).
ALTER TABLE "User" ADD COLUMN "passwordPlain" TEXT;
