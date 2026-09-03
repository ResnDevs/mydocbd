import { prisma } from '@connected-care/db';

let assistantInviteSchemaReady = false;
let assistantInviteSchemaRunning = false;

const STATEMENTS = [
  `ALTER TABLE "AssistantInvite" ADD COLUMN IF NOT EXISTS "email" TEXT`,
  `ALTER TABLE "AssistantInvite" ALTER COLUMN "phone" DROP NOT NULL`,
  `CREATE INDEX IF NOT EXISTS "AssistantInvite_email_idx" ON "AssistantInvite"("email")`,
];

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timeout after ${ms}ms`)), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

/** Email field + optional phone on AssistantInvite — safe when migrate deploy is unavailable. */
export async function ensureAssistantInviteSchema() {
  if (assistantInviteSchemaReady || assistantInviteSchemaRunning) return;
  assistantInviteSchemaRunning = true;
  try {
    const probe = await withTimeout(
      prisma.$queryRawUnsafe<{ exists: boolean }[]>(
        `SELECT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'AssistantInvite' AND column_name = 'email'
        ) AS exists`,
      ),
      4000,
    );
    if (probe[0]?.exists) {
      assistantInviteSchemaReady = true;
      return;
    }
    for (const sql of STATEMENTS) {
      await withTimeout(prisma.$executeRawUnsafe(sql), 8000);
    }
    assistantInviteSchemaReady = true;
  } catch (e) {
    console.warn('[AssistantInvite] ensureAssistantInviteSchema failed:', e);
  } finally {
    assistantInviteSchemaRunning = false;
  }
}
