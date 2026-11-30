-- Card money of a fleet driver's trips goes to the fleet owner (2026-11-30).
ALTER TABLE "Assignment" ADD COLUMN "payFleetId" TEXT;
CREATE INDEX "Assignment_payFleetId_endedAt_idx" ON "Assignment"("payFleetId", "endedAt");
ALTER TABLE "Fleet" ADD COLUMN "iban" TEXT, ADD COLUMN "ibanHolder" TEXT;

CREATE TABLE "FleetPayout" (
    "id" TEXT NOT NULL,
    "fleetId" TEXT NOT NULL,
    "fromDay" TEXT NOT NULL,
    "toDay" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paidById" TEXT,
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "providerRef" TEXT,
    "note" TEXT,
    "voidedAt" TIMESTAMP(3),
    "voidedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FleetPayout_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "FleetPayout_providerRef_key" ON "FleetPayout"("providerRef");
CREATE INDEX "FleetPayout_fleetId_fromDay_idx" ON "FleetPayout"("fleetId", "fromDay");
ALTER TABLE "FleetPayout" ADD CONSTRAINT "FleetPayout_fleetId_fkey" FOREIGN KEY ("fleetId") REFERENCES "Fleet"("id") ON DELETE CASCADE ON UPDATE CASCADE;
