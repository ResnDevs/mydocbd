-- Phase 10: branches. Generated part first, then what schema.prisma cannot say.

-- AlterTable
ALTER TABLE "CashierShift" ADD COLUMN     "branchId" TEXT;

-- AlterTable
ALTER TABLE "Chamber" ADD COLUMN     "branchId" TEXT;

-- AlterTable
ALTER TABLE "Employee" ADD COLUMN     "branchId" TEXT;

-- AlterTable
ALTER TABLE "Equipment" ADD COLUMN     "branchId" TEXT;

-- AlterTable
ALTER TABLE "InventoryItem" ADD COLUMN     "branchId" TEXT;

-- AlterTable
ALTER TABLE "Theatre" ADD COLUMN     "branchId" TEXT;

-- AlterTable
ALTER TABLE "Ward" ADD COLUMN     "branchId" TEXT;

-- CreateTable
CREATE TABLE "Branch" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "address" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Branch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserBranch" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserBranch_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Branch_organizationId_active_idx" ON "Branch"("organizationId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "Branch_organizationId_name_key" ON "Branch"("organizationId", "name");

-- CreateIndex
CREATE INDEX "UserBranch_branchId_idx" ON "UserBranch"("branchId");

-- CreateIndex
CREATE UNIQUE INDEX "UserBranch_userId_branchId_key" ON "UserBranch"("userId", "branchId");

-- CreateIndex
CREATE INDEX "CashierShift_organizationId_branchId_idx" ON "CashierShift"("organizationId", "branchId");

-- CreateIndex
CREATE INDEX "Chamber_organizationId_branchId_idx" ON "Chamber"("organizationId", "branchId");

-- CreateIndex
CREATE INDEX "Employee_organizationId_branchId_idx" ON "Employee"("organizationId", "branchId");

-- CreateIndex
CREATE INDEX "Equipment_organizationId_branchId_idx" ON "Equipment"("organizationId", "branchId");

-- CreateIndex
CREATE INDEX "InventoryItem_organizationId_branchId_idx" ON "InventoryItem"("organizationId", "branchId");

-- CreateIndex
CREATE INDEX "Theatre_organizationId_branchId_idx" ON "Theatre"("organizationId", "branchId");

-- CreateIndex
CREATE INDEX "Ward_organizationId_branchId_idx" ON "Ward"("organizationId", "branchId");

-- AddForeignKey
ALTER TABLE "Chamber" ADD CONSTRAINT "Chamber_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryItem" ADD CONSTRAINT "InventoryItem_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ward" ADD CONSTRAINT "Ward_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Equipment" ADD CONSTRAINT "Equipment_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Theatre" ADD CONSTRAINT "Theatre_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashierShift" ADD CONSTRAINT "CashierShift_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Branch" ADD CONSTRAINT "Branch_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserBranch" ADD CONSTRAINT "UserBranch_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserBranch" ADD CONSTRAINT "UserBranch_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- At most one default branch per clinic. Partial, so schema.prisma cannot say it.
CREATE UNIQUE INDEX "Branch_one_default_per_org" ON "Branch"("organizationId") WHERE "isDefault";

-- Every clinic gets its default branch, and everything it already has is put in it.
INSERT INTO "Branch" ("id", "organizationId", "name", "isDefault", "active", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, o."id", 'Main', true, true, now(), now() FROM "Organization" o;

UPDATE "Chamber"       t SET "branchId" = b."id" FROM "Branch" b WHERE b."organizationId" = t."organizationId" AND b."isDefault" AND t."branchId" IS NULL;
UPDATE "Ward"          t SET "branchId" = b."id" FROM "Branch" b WHERE b."organizationId" = t."organizationId" AND b."isDefault" AND t."branchId" IS NULL;
UPDATE "Theatre"       t SET "branchId" = b."id" FROM "Branch" b WHERE b."organizationId" = t."organizationId" AND b."isDefault" AND t."branchId" IS NULL;
UPDATE "InventoryItem" t SET "branchId" = b."id" FROM "Branch" b WHERE b."organizationId" = t."organizationId" AND b."isDefault" AND t."branchId" IS NULL;
UPDATE "CashierShift"  t SET "branchId" = b."id" FROM "Branch" b WHERE b."organizationId" = t."organizationId" AND b."isDefault" AND t."branchId" IS NULL;
UPDATE "Equipment"     t SET "branchId" = b."id" FROM "Branch" b WHERE b."organizationId" = t."organizationId" AND b."isDefault" AND t."branchId" IS NULL;
UPDATE "Employee"      t SET "branchId" = b."id" FROM "Branch" b WHERE b."organizationId" = t."organizationId" AND b."isDefault" AND t."branchId" IS NULL;

-- A row is never without a branch and never in another clinic's. Enforced here
-- rather than in each writer because the seeds, the scripts and writers that
-- predate branches all create these rows; a writer that forgets the branch gets
-- the clinic's default, and one that names another clinic's branch is refused.
CREATE FUNCTION assign_branch() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  found_org TEXT;
BEGIN
  IF NEW."branchId" IS NULL THEN
    SELECT "id" INTO NEW."branchId" FROM "Branch"
      WHERE "organizationId" = NEW."organizationId" AND "isDefault";
    IF NEW."branchId" IS NULL THEN
      -- A clinic created after this migration: its first branched row makes
      -- its default branch. DO NOTHING covers a concurrent writer doing the same.
      INSERT INTO "Branch" ("id", "organizationId", "name", "isDefault", "active", "createdAt", "updatedAt")
        VALUES (gen_random_uuid()::text, NEW."organizationId", 'Main', true, true, now(), now())
        ON CONFLICT DO NOTHING;
      SELECT "id" INTO NEW."branchId" FROM "Branch"
        WHERE "organizationId" = NEW."organizationId" AND "isDefault";
      IF NEW."branchId" IS NULL THEN
        RAISE EXCEPTION 'clinic % has no default branch', NEW."organizationId" USING ERRCODE = '23514';
      END IF;
    END IF;
    RETURN NEW;
  END IF;
  SELECT "organizationId" INTO found_org FROM "Branch" WHERE "id" = NEW."branchId";
  IF found_org IS DISTINCT FROM NEW."organizationId" THEN
    RAISE EXCEPTION 'branch % is not in clinic %', NEW."branchId", NEW."organizationId" USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER "Chamber_assign_branch"       BEFORE INSERT OR UPDATE OF "branchId", "organizationId" ON "Chamber"       FOR EACH ROW EXECUTE FUNCTION assign_branch();
CREATE TRIGGER "Ward_assign_branch"          BEFORE INSERT OR UPDATE OF "branchId", "organizationId" ON "Ward"          FOR EACH ROW EXECUTE FUNCTION assign_branch();
CREATE TRIGGER "Theatre_assign_branch"       BEFORE INSERT OR UPDATE OF "branchId", "organizationId" ON "Theatre"       FOR EACH ROW EXECUTE FUNCTION assign_branch();
CREATE TRIGGER "InventoryItem_assign_branch" BEFORE INSERT OR UPDATE OF "branchId", "organizationId" ON "InventoryItem" FOR EACH ROW EXECUTE FUNCTION assign_branch();
CREATE TRIGGER "CashierShift_assign_branch"  BEFORE INSERT OR UPDATE OF "branchId", "organizationId" ON "CashierShift"  FOR EACH ROW EXECUTE FUNCTION assign_branch();
CREATE TRIGGER "Equipment_assign_branch"     BEFORE INSERT OR UPDATE OF "branchId", "organizationId" ON "Equipment"     FOR EACH ROW EXECUTE FUNCTION assign_branch();
CREATE TRIGGER "Employee_assign_branch"      BEFORE INSERT OR UPDATE OF "branchId", "organizationId" ON "Employee"      FOR EACH ROW EXECUTE FUNCTION assign_branch();

-- A member of staff works only at their own clinic's branches.
CREATE FUNCTION user_branch_same_org() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "User" u JOIN "Branch" b ON b."organizationId" = u."organizationId"
    WHERE u."id" = NEW."userId" AND b."id" = NEW."branchId"
  ) THEN
    RAISE EXCEPTION 'branch % is not in the clinic of user %', NEW."branchId", NEW."userId" USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER "UserBranch_same_org" BEFORE INSERT OR UPDATE ON "UserBranch" FOR EACH ROW EXECUTE FUNCTION user_branch_same_org();
