-- CreateTable
CREATE TABLE "Theatre" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Theatre_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SurgeryCase" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "theatreId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "procedure" TEXT NOT NULL,
    "surgeonName" TEXT NOT NULL,
    "anaesthetistName" TEXT,
    "scheduledStart" TIMESTAMP(3) NOT NULL,
    "scheduledEnd" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'scheduled',
    "checklist" JSONB NOT NULL DEFAULT '{}',
    "signInAt" TIMESTAMP(3),
    "signInByName" TEXT,
    "timeOutAt" TIMESTAMP(3),
    "timeOutByName" TEXT,
    "signOutAt" TIMESTAMP(3),
    "signOutByName" TEXT,
    "startedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "cancelReason" TEXT,
    "notes" TEXT,
    "bookedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SurgeryCase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Observation" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "admissionId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "respiratoryRate" INTEGER NOT NULL,
    "spo2" INTEGER NOT NULL,
    "onOxygen" BOOLEAN NOT NULL,
    "systolicBp" INTEGER NOT NULL,
    "heartRate" INTEGER NOT NULL,
    "consciousness" TEXT NOT NULL,
    "temperature" DOUBLE PRECISION NOT NULL,
    "news2" INTEGER NOT NULL,
    "redFlag" BOOLEAN NOT NULL,
    "recordedById" TEXT NOT NULL,
    "recordedByName" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Observation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Theatre_organizationId_name_key" ON "Theatre"("organizationId", "name");

-- CreateIndex
CREATE INDEX "SurgeryCase_organizationId_scheduledStart_idx" ON "SurgeryCase"("organizationId", "scheduledStart");

-- CreateIndex
CREATE INDEX "SurgeryCase_theatreId_scheduledStart_idx" ON "SurgeryCase"("theatreId", "scheduledStart");

-- CreateIndex
CREATE INDEX "Observation_admissionId_recordedAt_idx" ON "Observation"("admissionId", "recordedAt");

-- AddForeignKey
ALTER TABLE "Theatre" ADD CONSTRAINT "Theatre_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SurgeryCase" ADD CONSTRAINT "SurgeryCase_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SurgeryCase" ADD CONSTRAINT "SurgeryCase_theatreId_fkey" FOREIGN KEY ("theatreId") REFERENCES "Theatre"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SurgeryCase" ADD CONSTRAINT "SurgeryCase_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Observation" ADD CONSTRAINT "Observation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Observation" ADD CONSTRAINT "Observation_admissionId_fkey" FOREIGN KEY ("admissionId") REFERENCES "Admission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Observation" ADD CONSTRAINT "Observation_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Hand-written: schema.prisma cannot express these.
ALTER TABLE "SurgeryCase" ADD CONSTRAINT "SurgeryCase_status" CHECK ("status" IN ('scheduled', 'in_progress', 'completed', 'cancelled'));
ALTER TABLE "SurgeryCase" ADD CONSTRAINT "SurgeryCase_times" CHECK ("scheduledEnd" > "scheduledStart");
ALTER TABLE "Observation" ADD CONSTRAINT "Observation_consciousness" CHECK ("consciousness" IN ('A', 'C', 'V', 'P', 'U'));
