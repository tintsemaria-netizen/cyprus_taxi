-- CreateEnum
CREATE TYPE "TicketKind" AS ENUM ('LOST_ITEM', 'FOUND_ITEM', 'PRICE', 'COMPLAINT_DRIVER', 'COMPLAINT_PASSENGER', 'OTHER');

-- CreateEnum
CREATE TYPE "TicketStatus" AS ENUM ('NEW', 'IN_PROGRESS', 'RESOLVED');

-- CreateTable
CREATE TABLE "SupportTicket" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "kind" "TicketKind" NOT NULL,
    "status" "TicketStatus" NOT NULL DEFAULT 'NEW',
    "openedBy" TEXT NOT NULL,
    "bookingId" TEXT,
    "passengerId" TEXT,
    "driverId" TEXT,
    "needsStaff" BOOLEAN NOT NULL DEFAULT true,
    "assigneeId" TEXT,
    "botTopic" TEXT,
    "itemWhat" TEXT,
    "itemWhere" TEXT,
    "itemPickup" TEXT,
    "itemPhoto" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "SupportTicket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupportMessage" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "author" TEXT NOT NULL,
    "staffId" TEXT,
    "body" TEXT NOT NULL,
    "internal" BOOLEAN NOT NULL DEFAULT false,
    "lang" TEXT,
    "translations" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readByPassengerAt" TIMESTAMP(3),
    "readByDriverAt" TIMESTAMP(3),
    "readByStaffAt" TIMESTAMP(3),

    CONSTRAINT "SupportMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SupportTicket_number_key" ON "SupportTicket"("number");

-- CreateIndex
CREATE INDEX "SupportTicket_status_needsStaff_lastMessageAt_idx" ON "SupportTicket"("status", "needsStaff", "lastMessageAt");

-- CreateIndex
CREATE INDEX "SupportTicket_passengerId_lastMessageAt_idx" ON "SupportTicket"("passengerId", "lastMessageAt");

-- CreateIndex
CREATE INDEX "SupportTicket_driverId_lastMessageAt_idx" ON "SupportTicket"("driverId", "lastMessageAt");

-- CreateIndex
CREATE INDEX "SupportTicket_bookingId_idx" ON "SupportTicket"("bookingId");

-- CreateIndex
CREATE INDEX "SupportMessage_ticketId_createdAt_idx" ON "SupportMessage"("ticketId", "createdAt");

-- AddForeignKey
ALTER TABLE "SupportMessage" ADD CONSTRAINT "SupportMessage_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "SupportTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

