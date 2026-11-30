-- CreateTable
CREATE TABLE "ViewAsSession" (
    "id" TEXT NOT NULL,
    "tokenDigest" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "driverId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "ViewAsSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ViewAsSession_tokenDigest_key" ON "ViewAsSession"("tokenDigest");

-- CreateIndex
CREATE INDEX "ViewAsSession_staffId_endedAt_idx" ON "ViewAsSession"("staffId", "endedAt");

