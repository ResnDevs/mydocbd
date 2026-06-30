-- Assistant invites: optional phone, add email for email-based invitations

ALTER TABLE "AssistantInvite" ADD COLUMN IF NOT EXISTS "email" TEXT;
ALTER TABLE "AssistantInvite" ALTER COLUMN "phone" DROP NOT NULL;

CREATE INDEX IF NOT EXISTS "AssistantInvite_email_idx" ON "AssistantInvite"("email");
