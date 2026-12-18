ALTER TABLE "ma_log" ADD COLUMN "tenantId" TEXT;
CREATE INDEX "ma_log_tenantId_at_id_idx" ON "ma_log"("tenantId", "at", "id");
