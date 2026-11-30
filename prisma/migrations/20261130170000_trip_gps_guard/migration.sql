-- Driver GPS lost during a trip (2026-11-30): gap records, app heartbeat, passenger route points, consent, price cap.
ALTER TABLE "Passenger" ADD COLUMN "routeConsent" BOOLEAN;
ALTER TABLE "Booking" ADD COLUMN "routeConsent" BOOLEAN;
ALTER TABLE "Fare" ADD COLUMN "noGpsSec" INTEGER, ADD COLUMN "noGpsCapped" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "TripGpsGap" (
  "id" TEXT NOT NULL, "bookingId" TEXT NOT NULL, "driverId" TEXT NOT NULL, "kind" TEXT NOT NULL,
  "startedAt" TIMESTAMP(3) NOT NULL, "endedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TripGpsGap_pkey" PRIMARY KEY ("id"));
CREATE INDEX "TripGpsGap_bookingId_idx" ON "TripGpsGap"("bookingId");
CREATE INDEX "TripGpsGap_driverId_startedAt_idx" ON "TripGpsGap"("driverId", "startedAt");
CREATE INDEX "TripGpsGap_endedAt_idx" ON "TripGpsGap"("endedAt");

CREATE TABLE "DriverAppPulse" ("driverId" TEXT NOT NULL, "at" TIMESTAMP(3) NOT NULL, "gpsState" TEXT NOT NULL,
  CONSTRAINT "DriverAppPulse_pkey" PRIMARY KEY ("driverId"));

CREATE TABLE "PassengerGpsSample" (
  "id" TEXT NOT NULL, "bookingId" TEXT NOT NULL, "lat" DOUBLE PRECISION NOT NULL, "lng" DOUBLE PRECISION NOT NULL,
  "accuracyM" DOUBLE PRECISION NOT NULL, "sampledAt" TIMESTAMP(3) NOT NULL, "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PassengerGpsSample_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "PassengerGpsSample_bookingId_sampledAt_key" ON "PassengerGpsSample"("bookingId", "sampledAt");
CREATE INDEX "PassengerGpsSample_receivedAt_idx" ON "PassengerGpsSample"("receivedAt");
