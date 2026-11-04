-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "imagingOrderId" TEXT;

-- CreateTable
CREATE TABLE "ImagingImage" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "imagingOrderId" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "uploadedByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ImagingImage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ImagingImage_imagingOrderId_idx" ON "ImagingImage"("imagingOrderId");

-- AddForeignKey
ALTER TABLE "ImagingImage" ADD CONSTRAINT "ImagingImage_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImagingImage" ADD CONSTRAINT "ImagingImage_imagingOrderId_fkey" FOREIGN KEY ("imagingOrderId") REFERENCES "ImagingOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Hand-written: schema.prisma cannot express a partial unique index. One study
-- is billed at most once while that invoice stands; voiding it frees the study.
CREATE UNIQUE INDEX "Invoice_imagingOrderId_live" ON "Invoice"("imagingOrderId") WHERE "imagingOrderId" IS NOT NULL AND "voidedAt" IS NULL;
