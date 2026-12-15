-- CreateEnum
CREATE TYPE "DemoService" AS ENUM ('API', 'Search', 'Payments');

-- CreateTable
CREATE TABLE "DemoProbe" (
    "id" UUID NOT NULL,
    "service" "DemoService" NOT NULL,
    "observedAt" TIMESTAMPTZ(3) NOT NULL,
    "available" BOOLEAN NOT NULL,
    "latencyMs" INTEGER NOT NULL,
    "uptimeSec" INTEGER NOT NULL,
    "batteryPct" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "DemoProbe_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DemoProbe_observedAt_idx" ON "DemoProbe"("observedAt");

-- CreateIndex
CREATE UNIQUE INDEX "DemoProbe_service_observedAt_key" ON "DemoProbe"("service", "observedAt");

