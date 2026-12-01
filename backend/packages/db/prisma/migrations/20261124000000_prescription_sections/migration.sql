-- The sections of a Bangladeshi prescription beside the diagnosis and the
-- medicines: chief complaints, examination findings, history, investigations
-- advised, and when to come back.
ALTER TABLE "Prescription" ADD COLUMN     "chiefComplaints" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "examination" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "followUpDays" INTEGER,
ADD COLUMN     "followUpNote" TEXT,
ADD COLUMN     "history" TEXT,
ADD COLUMN     "investigations" JSONB NOT NULL DEFAULT '[]';

-- "Come back after N days": a day at least, a year at most.
ALTER TABLE "Prescription" ADD CONSTRAINT "Prescription_followUpDays_range" CHECK ("followUpDays" IS NULL OR "followUpDays" BETWEEN 1 AND 365);
