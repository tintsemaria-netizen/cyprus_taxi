-- CreateEnum
CREATE TYPE "TariffStatus" AS ENUM ('PROPOSED', 'ACTIVE', 'SUPERSEDED', 'REJECTED');

-- CreateTable
CREATE TABLE "TariffVersion" (
    "id" TEXT NOT NULL,
    "version" SERIAL NOT NULL,
    "values" JSONB NOT NULL,
    "status" "TariffStatus" NOT NULL DEFAULT 'PROPOSED',
    "note" TEXT,
    "proposedById" TEXT NOT NULL,
    "proposedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "activatedAt" TIMESTAMP(3),

    CONSTRAINT "TariffVersion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TariffVersion_version_key" ON "TariffVersion"("version");

-- CreateIndex
CREATE INDEX "TariffVersion_status_idx" ON "TariffVersion"("status");


-- At most one active tariff and one waiting for approval (raw SQL: Prisma cannot express partial indexes).
CREATE UNIQUE INDEX "TariffVersion_one_active" ON "TariffVersion"("status") WHERE "status" = 'ACTIVE';
CREATE UNIQUE INDEX "TariffVersion_one_proposed" ON "TariffVersion"("status") WHERE "status" = 'PROPOSED';
