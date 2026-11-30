-- CreateTable
CREATE TABLE "AccessBlock" (
    "id" TEXT NOT NULL,
    "driverId" TEXT,
    "passengerId" TEXT,
    "reason" TEXT NOT NULL,
    "note" TEXT,
    "until" TIMESTAMP(3),
    "prevEligibility" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "liftedAt" TIMESTAMP(3),
    "liftedById" TEXT,

    CONSTRAINT "AccessBlock_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AccessBlock_driverId_liftedAt_idx" ON "AccessBlock"("driverId", "liftedAt");

-- CreateIndex
CREATE INDEX "AccessBlock_passengerId_liftedAt_idx" ON "AccessBlock"("passengerId", "liftedAt");

-- CreateIndex
CREATE INDEX "AccessBlock_liftedAt_until_idx" ON "AccessBlock"("liftedAt", "until");

