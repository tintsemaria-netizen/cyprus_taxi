-- Card money of a fleet driver's trips goes to the fleet owner (2026-11-30).
ALTER TABLE "Assignment" ADD COLUMN "payFleetId" TEXT;
CREATE INDEX "Assignment_payFleetId_endedAt_idx" ON "Assignment"("payFleetId", "endedAt");
ALTER TABLE "Fleet" ADD COLUMN "iban" TEXT, ADD COLUMN "ibanHolder" TEXT;
