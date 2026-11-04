-- CreateTable
CREATE TABLE "FluidEntry" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "admissionId" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "route" TEXT NOT NULL,
    "volumeMl" INTEGER NOT NULL,
    "recordedByName" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FluidEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VentilatorSetting" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "admissionId" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "fio2" INTEGER NOT NULL,
    "peep" INTEGER,
    "tidalVolumeMl" INTEGER,
    "setRate" INTEGER,
    "pressureSupport" INTEGER,
    "peakPressure" INTEGER,
    "note" TEXT,
    "recordedByName" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VentilatorSetting_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FluidEntry_admissionId_recordedAt_idx" ON "FluidEntry"("admissionId", "recordedAt");

-- CreateIndex
CREATE INDEX "VentilatorSetting_admissionId_recordedAt_idx" ON "VentilatorSetting"("admissionId", "recordedAt");

-- AddForeignKey
ALTER TABLE "FluidEntry" ADD CONSTRAINT "FluidEntry_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FluidEntry" ADD CONSTRAINT "FluidEntry_admissionId_fkey" FOREIGN KEY ("admissionId") REFERENCES "Admission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VentilatorSetting" ADD CONSTRAINT "VentilatorSetting_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VentilatorSetting" ADD CONSTRAINT "VentilatorSetting_admissionId_fkey" FOREIGN KEY ("admissionId") REFERENCES "Admission"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Hand-written: schema.prisma cannot express these.
ALTER TABLE "FluidEntry" ADD CONSTRAINT "FluidEntry_values" CHECK (
  "volumeMl" > 0 AND (
    ("direction" = 'in' AND "route" IN ('oral', 'iv', 'blood', 'feed')) OR
    ("direction" = 'out' AND "route" IN ('urine', 'drain', 'vomit', 'aspirate', 'stool', 'other'))
  )
);
ALTER TABLE "VentilatorSetting" ADD CONSTRAINT "VentilatorSetting_values" CHECK (
  "mode" IN ('VC-AC', 'PC-AC', 'SIMV', 'PSV', 'CPAP', 'BiPAP', 'HFNC') AND "fio2" BETWEEN 21 AND 100
);
