-- Non-destructive migration for multi-team membership, controlled TeamPosition,
-- team-scoped SystemActivityLog context, Candidate claim fields, and Delegation indexes.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'TeamPosition') THEN
    CREATE TYPE "TeamPosition" AS ENUM ('LEAD', 'CO_LEAD', 'MEMBER');
  END IF;
END$$;

-- Allow multiple team memberships per user
DROP INDEX IF EXISTS "TeamMember_userId_key";

ALTER TABLE "TeamMember"
  ADD COLUMN IF NOT EXISTS "positionRole" "TeamPosition" NOT NULL DEFAULT 'MEMBER';

-- Backfill positionRole from existing position strings
UPDATE "TeamMember"
SET "positionRole" = CASE
  WHEN LOWER(TRIM("position")) IN ('lead', 'president', 'secretary', 'club secretary', 'professor in charge', 'professor-in-charge')
    THEN 'LEAD'::"TeamPosition"
  WHEN LOWER(TRIM("position")) IN ('co-lead', 'colead', 'vice president', 'joint secretary', 'treasurer', 'coordinator', 'co-coordinator', 'co pi patna', 'co pi bihta')
    THEN 'CO_LEAD'::"TeamPosition"
  ELSE 'MEMBER'::"TeamPosition"
END;

CREATE INDEX IF NOT EXISTS "TeamMember_teamId_positionRole_idx"
  ON "TeamMember"("teamId", "positionRole");

-- Candidate verification / claim fields
ALTER TABLE "Candidate"
  ADD COLUMN IF NOT EXISTS "claimTokenExpiresAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "claimTokenHash" TEXT,
  ADD COLUMN IF NOT EXISTS "emailVerifiedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "Candidate_claimTokenHash_key"
  ON "Candidate"("claimTokenHash");

-- Team-scoped SystemActivityLog context
ALTER TABLE "SystemActivityLog"
  ADD COLUMN IF NOT EXISTS "resource" TEXT,
  ADD COLUMN IF NOT EXISTS "targetEntity" TEXT,
  ADD COLUMN IF NOT EXISTS "targetId" TEXT,
  ADD COLUMN IF NOT EXISTS "teamId" TEXT;

-- Backfill teamId from existing JSON details where valid team exists
UPDATE "SystemActivityLog" AS s
SET "teamId" = s."details"->>'teamId'
WHERE s."teamId" IS NULL
  AND s."details" IS NOT NULL
  AND s."details"->>'teamId' IS NOT NULL
  AND EXISTS (SELECT 1 FROM "Team" t WHERE t."id" = s."details"->>'teamId');

CREATE INDEX IF NOT EXISTS "SystemActivityLog_teamId_idx" ON "SystemActivityLog"("teamId");
CREATE INDEX IF NOT EXISTS "SystemActivityLog_teamId_timestamp_idx" ON "SystemActivityLog"("teamId", "timestamp");
CREATE INDEX IF NOT EXISTS "SystemActivityLog_teamId_userId_timestamp_idx" ON "SystemActivityLog"("teamId", "userId", "timestamp");
CREATE INDEX IF NOT EXISTS "SystemActivityLog_resource_timestamp_idx" ON "SystemActivityLog"("resource", "timestamp");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'SystemActivityLog_teamId_fkey'
  ) THEN
    ALTER TABLE "SystemActivityLog"
      ADD CONSTRAINT "SystemActivityLog_teamId_fkey"
      FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END$$;

-- Composite index for active delegation queries
CREATE INDEX IF NOT EXISTS "PermissionDelegation_teamId_toUserId_resource_revokedAt_exp_idx"
  ON "PermissionDelegation"("teamId", "toUserId", "resource", "revokedAt", "expiresAt");
