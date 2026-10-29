-- Authenticator enrolments move out of Organization.settings into their own
-- table. The copy runs before the settings key is removed, so a failure in it
-- leaves the old data where it was. Entries the copy skips -- for a user that
-- no longer exists, or without a secret -- could not have been used to sign in.
--
-- To put them back (only needed if this release is rolled back to code that
-- reads settings.twoFactor):
--   UPDATE "Organization" o SET "settings" = o."settings" || jsonb_build_object('twoFactor',
--     (SELECT jsonb_object_agg(t."userId", jsonb_build_object('secret', t."secret", 'enabled', t."enabled"))
--        FROM "UserTwoFactor" t JOIN "User" u ON u."id" = t."userId" WHERE u."organizationId" = o."id"))
--   WHERE EXISTS (SELECT 1 FROM "UserTwoFactor" t JOIN "User" u ON u."id" = t."userId" WHERE u."organizationId" = o."id");

CREATE TABLE "UserTwoFactor" (
    "userId" TEXT NOT NULL,
    "secret" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "lastUsedStep" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserTwoFactor_pkey" PRIMARY KEY ("userId")
);

ALTER TABLE "UserTwoFactor" ADD CONSTRAINT "UserTwoFactor_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- settings.twoFactor is { <userId>: { secret, enabled } }. Entries for users
-- that no longer exist, or without a secret, have nothing to move.
INSERT INTO "UserTwoFactor" ("userId", "secret", "enabled", "updatedAt")
SELECT entry.key,
       entry.value->>'secret',
       COALESCE((entry.value->>'enabled')::boolean, false),
       CURRENT_TIMESTAMP
FROM "Organization" o
CROSS JOIN LATERAL jsonb_each(
    CASE WHEN jsonb_typeof(o."settings"->'twoFactor') = 'object' THEN o."settings"->'twoFactor' ELSE '{}'::jsonb END
) AS entry
JOIN "User" u ON u."id" = entry.key AND u."organizationId" = o."id"
WHERE jsonb_typeof(entry.value) = 'object'
  AND COALESCE(entry.value->>'secret', '') <> ''
ON CONFLICT ("userId") DO NOTHING;

UPDATE "Organization" SET "settings" = "settings" - 'twoFactor'
WHERE jsonb_typeof("settings") = 'object' AND "settings" ? 'twoFactor';
