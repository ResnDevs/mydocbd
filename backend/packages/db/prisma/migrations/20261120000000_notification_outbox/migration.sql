-- CreateTable
CREATE TABLE "NotificationOutbox" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT,
    "eventKey" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "subject" TEXT,
    "body" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),
    "lastError" TEXT,
    "outcome" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NotificationOutbox_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "NotificationOutbox_eventKey_key" ON "NotificationOutbox"("eventKey");

-- CreateIndex
CREATE INDEX "NotificationOutbox_status_nextAttemptAt_idx" ON "NotificationOutbox"("status", "nextAttemptAt");

-- CreateIndex
CREATE INDEX "NotificationOutbox_organizationId_createdAt_idx" ON "NotificationOutbox"("organizationId", "createdAt");

-- AddForeignKey
ALTER TABLE "NotificationOutbox" ADD CONSTRAINT "NotificationOutbox_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Hand-written: what schema.prisma cannot say.
ALTER TABLE "NotificationOutbox" ADD CONSTRAINT "NotificationOutbox_channel" CHECK ("channel" IN ('push', 'sms', 'email'));
ALTER TABLE "NotificationOutbox" ADD CONSTRAINT "NotificationOutbox_status" CHECK ("status" IN ('pending', 'sent', 'parked'));
-- Sent exactly when it has a time it was sent.
ALTER TABLE "NotificationOutbox" ADD CONSTRAINT "NotificationOutbox_sent" CHECK (("status" = 'sent') = ("sentAt" IS NOT NULL));
-- Parked only after the fifth failure.
ALTER TABLE "NotificationOutbox" ADD CONSTRAINT "NotificationOutbox_parked" CHECK ("status" <> 'parked' OR "attempts" >= 5);
ALTER TABLE "NotificationOutbox" ADD CONSTRAINT "NotificationOutbox_attempts" CHECK ("attempts" >= 0);
ALTER TABLE "NotificationOutbox" ADD CONSTRAINT "NotificationOutbox_body" CHECK (length("body") > 0 AND length("recipient") > 0);
