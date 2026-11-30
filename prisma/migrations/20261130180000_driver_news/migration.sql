-- CreateTable
CREATE TABLE "DriverNews" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "lang" TEXT,
    "translations" JSONB,
    "audience" TEXT NOT NULL,
    "city" TEXT,
    "fleetId" TEXT,
    "important" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DriverNews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DriverNewsRecipient" (
    "newsId" TEXT NOT NULL,
    "driverId" TEXT NOT NULL,
    "readAt" TIMESTAMP(3),

    CONSTRAINT "DriverNewsRecipient_pkey" PRIMARY KEY ("newsId","driverId")
);

-- CreateIndex
CREATE INDEX "DriverNews_createdAt_idx" ON "DriverNews"("createdAt");

-- CreateIndex
CREATE INDEX "DriverNewsRecipient_driverId_readAt_idx" ON "DriverNewsRecipient"("driverId", "readAt");

-- AddForeignKey
ALTER TABLE "DriverNewsRecipient" ADD CONSTRAINT "DriverNewsRecipient_newsId_fkey" FOREIGN KEY ("newsId") REFERENCES "DriverNews"("id") ON DELETE CASCADE ON UPDATE CASCADE;

