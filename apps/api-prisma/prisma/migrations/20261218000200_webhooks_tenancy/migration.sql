ALTER TABLE "ma_webhook" ADD COLUMN "tenantId" TEXT;
CREATE INDEX "ma_webhook_tenantId_createdAt_idx" ON "ma_webhook"("tenantId", "createdAt");
