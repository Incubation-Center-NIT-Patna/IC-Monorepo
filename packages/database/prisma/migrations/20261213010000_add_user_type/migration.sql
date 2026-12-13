-- Non-destructive migration to introduce UserType identity separation
-- Fail-safe default is CANDIDATE (never ADMIN_USER).

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'UserType') THEN
    CREATE TYPE "UserType" AS ENUM ('ADMIN_USER', 'CANDIDATE', 'EVENT_PARTICIPANT');
  END IF;
END$$;

ALTER TABLE "user"
  ADD COLUMN IF NOT EXISTS "userType" "UserType" NOT NULL DEFAULT 'CANDIDATE';

-- Backfill Event Participants (users with event participations and no admin/team/manual origin)
UPDATE "user" AS u
SET "userType" = 'EVENT_PARTICIPANT'::"UserType"
WHERE EXISTS (
    SELECT 1 FROM "EventParticipant" ep WHERE ep."userId" = u."id"
  )
  AND NOT EXISTS (
    SELECT 1 FROM "TeamMember" tm WHERE tm."userId" = u."id"
  )
  AND NOT EXISTS (
    SELECT 1 FROM "UserRole" ur
    JOIN "Role" r ON r."id" = ur."roleId"
    WHERE ur."userId" = u."id" AND LOWER(TRIM(r."name")) IN ('super admin', 'developer')
  );

-- Backfill legitimate existing Admin Portal users (manual/system created, team members, or verified non-candidate staff)
UPDATE "user" AS u
SET "userType" = 'ADMIN_USER'::"UserType"
WHERE (
    u."creationSource" IN ('manual', 'system')
    OR EXISTS (SELECT 1 FROM "TeamMember" tm WHERE tm."userId" = u."id")
    OR EXISTS (
      SELECT 1 FROM "UserRole" ur
      JOIN "Role" r ON r."id" = ur."roleId"
      WHERE ur."userId" = u."id" AND LOWER(TRIM(r."name")) IN ('super admin', 'developer')
    )
  )
  AND u."userType" <> 'EVENT_PARTICIPANT'::"UserType";

-- Any user linked from Candidate who is NOT a team member and NOT a Super Admin/Developer
-- remains CANDIDATE (fail-safe).
UPDATE "user" AS u
SET "userType" = 'CANDIDATE'::"UserType"
WHERE EXISTS (
    SELECT 1 FROM "Candidate" c WHERE c."linkedUserId" = u."id"
  )
  AND NOT EXISTS (
    SELECT 1 FROM "TeamMember" tm WHERE tm."userId" = u."id"
  )
  AND NOT EXISTS (
    SELECT 1 FROM "UserRole" ur
    JOIN "Role" r ON r."id" = ur."roleId"
    WHERE ur."userId" = u."id" AND LOWER(TRIM(r."name")) IN ('super admin', 'developer')
  );

CREATE INDEX IF NOT EXISTS "user_userType_idx" ON "user"("userType");
