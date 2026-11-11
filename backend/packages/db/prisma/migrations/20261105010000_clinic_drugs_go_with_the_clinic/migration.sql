-- DropForeignKey
ALTER TABLE "Drug" DROP CONSTRAINT "Drug_organizationId_fkey";

-- AddForeignKey
ALTER TABLE "Drug" ADD CONSTRAINT "Drug_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

