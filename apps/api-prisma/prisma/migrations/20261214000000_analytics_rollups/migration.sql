-- CreateTable
CREATE TABLE "ma_analytics_state" (
    "id" UUID NOT NULL,
    "resource" TEXT NOT NULL,
    "version" UUID NOT NULL,

    CONSTRAINT "ma_analytics_state_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ma_analytics_rollup" (
    "id" UUID NOT NULL,
    "resource" TEXT NOT NULL,
    "date_field" TEXT NOT NULL,
    "definition_hash" TEXT NOT NULL,
    "scope_hash" TEXT NOT NULL,
    "grain" TEXT NOT NULL,
    "bucket_start" TIMESTAMPTZ(3) NOT NULL,
    "computed_at" TIMESTAMPTZ(3) NOT NULL,
    "groups" JSONB NOT NULL,

    CONSTRAINT "ma_analytics_rollup_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ma_analytics_state_resource_key" ON "ma_analytics_state"("resource");

-- CreateIndex
CREATE INDEX "ma_analytics_rollup_resource_bucket_start_idx" ON "ma_analytics_rollup"("resource", "bucket_start");

-- CreateIndex
CREATE INDEX "ma_analytics_rollup_resource_computed_at_idx" ON "ma_analytics_rollup"("resource", "computed_at");

-- CreateIndex
CREATE UNIQUE INDEX "ma_analytics_rollup_resource_definition_hash_scope_hash_gra_key" ON "ma_analytics_rollup"("resource", "definition_hash", "scope_hash", "grain", "bucket_start");

