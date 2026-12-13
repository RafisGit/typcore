-- Drop older unranked leaderboard index before adding eligibility-scoped composite indexes
DROP INDEX IF EXISTS "test_results_created_at_wpm_idx";

-- Align users table with Supabase OAuth & unique usernames
ALTER TABLE "users"
  ADD COLUMN "name" TEXT,
  ADD COLUMN "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

WITH ranked_users AS (
  SELECT
    "id",
    "username",
    ROW_NUMBER() OVER (PARTITION BY "username" ORDER BY "created_at" ASC, "id" ASC) AS "rn"
  FROM "users"
)
UPDATE "users" u
SET "username" = LEFT(u."username", 22) || '_' || SUBSTR(md5(u."id"), 1, 6)
FROM ranked_users r
WHERE u."id" = r."id" AND r."rn" > 1;

CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- Migrate consumed_test_tokens to store SHA-256 token_hash instead of raw jti
ALTER TABLE "consumed_test_tokens" DROP CONSTRAINT "consumed_test_tokens_pkey";
ALTER TABLE "consumed_test_tokens" RENAME COLUMN "jti" TO "id";
ALTER TABLE "consumed_test_tokens" ADD COLUMN "token_hash" TEXT;
UPDATE "consumed_test_tokens"
SET "token_hash" = encode(sha256(convert_to("id", 'UTF8')), 'hex')
WHERE "token_hash" IS NULL;
ALTER TABLE "consumed_test_tokens" ALTER COLUMN "token_hash" SET NOT NULL;
ALTER TABLE "consumed_test_tokens" ADD CONSTRAINT "consumed_test_tokens_pkey" PRIMARY KEY ("id");
CREATE UNIQUE INDEX "consumed_test_tokens_token_hash_key" ON "consumed_test_tokens"("token_hash");
CREATE INDEX "consumed_test_tokens_user_id_idx" ON "consumed_test_tokens"("user_id");

-- Add ranked eligibility flag and composite ranking indexes on test_results
ALTER TABLE "test_results"
  ADD COLUMN "is_ranked_eligible" BOOLEAN NOT NULL DEFAULT true;
UPDATE "test_results"
SET "is_ranked_eligible" = false
WHERE "mode" NOT IN ('time', 'words');

CREATE INDEX "test_results_is_ranked_eligible_mode_created_at_wpm_idx"
  ON "test_results"("is_ranked_eligible", "mode", "created_at" DESC, "wpm" DESC);
CREATE INDEX "test_results_is_ranked_eligible_created_at_wpm_idx"
  ON "test_results"("is_ranked_eligible", "created_at" DESC, "wpm" DESC);

-- Add best_accuracy and FK index on personal_bests
ALTER TABLE "personal_bests"
  ADD COLUMN "best_accuracy" INTEGER NOT NULL DEFAULT 0;
UPDATE "personal_bests" pb
SET "best_accuracy" = tr."accuracy"
FROM "test_results" tr
WHERE tr."id" = pb."result_id";

CREATE INDEX "personal_bests_result_id_idx" ON "personal_bests"("result_id");

-- Defense in depth for Supabase: enable Row Level Security on exposed public tables
-- and revoke direct PostgREST anon/authenticated privileges (Prisma connects as DB owner).
ALTER TABLE "public"."users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."accounts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."consumed_test_tokens" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."test_results" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."personal_bests" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE
      "public"."users",
      "public"."accounts",
      "public"."consumed_test_tokens",
      "public"."test_results",
      "public"."personal_bests"
    FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE
      "public"."users",
      "public"."accounts",
      "public"."consumed_test_tokens",
      "public"."test_results",
      "public"."personal_bests"
    FROM authenticated;
  END IF;
END $$;
