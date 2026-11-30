-- A driver joins a fleet by the owner's invitation; a new account carries his own documents over (2026-11-30).
ALTER TABLE "DriverApplication" ADD COLUMN "fleetId" TEXT, ADD COLUMN "fleetInviteId" TEXT, ADD COLUMN "carriedFromId" TEXT;

CREATE TABLE "FleetInvite" (
    "id" TEXT NOT NULL,
    "fleetId" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "tokenDigest" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "applicationId" TEXT,
    "revokedAt" TIMESTAMP(3),
    CONSTRAINT "FleetInvite_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "FleetInvite_tokenDigest_key" ON "FleetInvite"("tokenDigest");
CREATE INDEX "FleetInvite_fleetId_createdAt_idx" ON "FleetInvite"("fleetId", "createdAt");
CREATE INDEX "FleetInvite_phone_idx" ON "FleetInvite"("phone");
ALTER TABLE "FleetInvite" ADD CONSTRAINT "FleetInvite_fleetId_fkey" FOREIGN KEY ("fleetId") REFERENCES "Fleet"("id") ON DELETE CASCADE ON UPDATE CASCADE;
