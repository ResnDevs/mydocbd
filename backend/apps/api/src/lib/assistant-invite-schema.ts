import { prisma } from '@connected-care/db';

let assistantInviteSchemaReady = false;

const STATEMENTS = [
  `ALTER TABLE "AssistantInvite" ADD COLUMN IF NOT EXISTS "email" TEXT`,
  `ALTER TABLE "AssistantInvite" ALTER COLUMN "phone" DROP NOT NULL`,
  `CREATE INDEX IF NOT EXISTS "AssistantInvite_email_idx" ON "AssistantInvite"("email")`,
];

/** Email field + optional phone on AssistantInvite — safe when migrate deploy is unavailable. */
export async function ensureAssistantInviteSchema() {
  if (assistantInviteSchemaReady) return;
  try {
    for (const sql of STATEMENTS) {
      await prisma.$executeRawUnsafe(sql);
    }
    assistantInviteSchemaReady = true;
  } catch (e) {
    console.warn('[AssistantInvite] ensureAssistantInviteSchema failed:', e);
  }
}
