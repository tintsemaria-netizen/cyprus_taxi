-- A system-made password (new account, admin reset) must be replaced at the next sign-in (2026-11-29).
ALTER TABLE "StaffUser" ADD COLUMN "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Passenger" ADD COLUMN "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;
