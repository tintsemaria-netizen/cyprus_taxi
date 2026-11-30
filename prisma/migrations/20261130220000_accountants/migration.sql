-- Our accountant and the driver's own accountant (2026-11-30).
ALTER TYPE "Role" ADD VALUE 'ACCOUNTANT';

CREATE TABLE "DriverAccountant" (
    "id" TEXT NOT NULL,
    "driverId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "tokenDigest" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    CONSTRAINT "DriverAccountant_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "DriverAccountant_tokenDigest_key" ON "DriverAccountant"("tokenDigest");
CREATE INDEX "DriverAccountant_driverId_idx" ON "DriverAccountant"("driverId");
ALTER TABLE "DriverAccountant" ADD CONSTRAINT "DriverAccountant_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "Driver"("id") ON DELETE CASCADE ON UPDATE CASCADE;
