-- CreateEnum
CREATE TYPE "UnitKind" AS ENUM ('ROOM', 'APARTMENT', 'DORM_BED');

-- CreateEnum
CREATE TYPE "UnitStatus" AS ENUM ('AVAILABLE', 'OCCUPIED', 'CLEANING', 'MAINTENANCE', 'OUT_OF_SERVICE');

-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT', 'CANCELLED', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "BookingSource" AS ENUM ('DIRECT', 'WALK_IN', 'PHONE', 'WHATSAPP', 'OTA', 'AGENT', 'OTHER');

-- CreateEnum
CREATE TYPE "StayKind" AS ENUM ('BOOKING', 'BLOCK');

-- CreateEnum
CREATE TYPE "GuestPaymentKind" AS ENUM ('RECEIPT', 'REFUND');

-- CreateEnum
CREATE TYPE "PaymentAppliedTo" AS ENUM ('ADVANCE', 'RECEIVABLE');

-- AlterTable
ALTER TABLE "Property" ADD COLUMN     "bookingSeq" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "UnitType" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "UnitKind" NOT NULL DEFAULT 'ROOM',
    "baseRate" DECIMAL(14,2) NOT NULL,
    "maxOccupancy" INTEGER NOT NULL DEFAULT 2,
    "taxRateId" TEXT,
    "description" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UnitType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Unit" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "typeId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "floor" TEXT,
    "status" "UnitStatus" NOT NULL DEFAULT 'AVAILABLE',
    "notes" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Unit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Guest" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "nationality" TEXT,
    "idType" TEXT,
    "idNumberEnc" TEXT,
    "idLast4" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Guest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Booking" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "guestId" TEXT NOT NULL,
    "status" "BookingStatus" NOT NULL DEFAULT 'CONFIRMED',
    "source" "BookingSource" NOT NULL DEFAULT 'DIRECT',
    "sourceNote" TEXT,
    "adults" INTEGER NOT NULL DEFAULT 1,
    "children" INTEGER NOT NULL DEFAULT 0,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "notes" TEXT,
    "checkedInAt" TIMESTAMP(3),
    "checkedOutAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "cancelReason" TEXT,
    "finalAmount" DECIMAL(14,2),
    "advanceApplied" DECIMAL(14,2),
    "finalisedAt" TIMESTAMP(3),
    "finalTransactionId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Booking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Stay" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "kind" "StayKind" NOT NULL DEFAULT 'BOOKING',
    "bookingId" TEXT,
    "unitId" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "blockReason" TEXT,
    "ratePerNight" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "priceBasis" "PriceBasis" NOT NULL DEFAULT 'EXCLUSIVE',
    "supply" "SupplyType" NOT NULL DEFAULT 'INTRA_STATE',
    "taxRateId" TEXT,
    "ratePercent" DECIMAL(6,3) NOT NULL DEFAULT 0,
    "treatment" "TaxTreatment" NOT NULL DEFAULT 'NON_GST',
    "nights" INTEGER NOT NULL DEFAULT 0,
    "taxable" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "cgst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "sgst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "igst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "totalTax" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "gross" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Stay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GuestPayment" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "kind" "GuestPaymentKind" NOT NULL,
    "appliedTo" "PaymentAppliedTo" NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "accountId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "reference" TEXT,
    "notes" TEXT,
    "transactionId" TEXT,
    "voidedAt" TIMESTAMP(3),
    "voidedById" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GuestPayment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UnitType_propertyId_name_key" ON "UnitType"("propertyId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Unit_propertyId_code_key" ON "Unit"("propertyId", "code");

-- CreateIndex
CREATE INDEX "Guest_propertyId_name_idx" ON "Guest"("propertyId", "name");

-- CreateIndex
CREATE INDEX "Guest_propertyId_phone_idx" ON "Guest"("propertyId", "phone");

-- CreateIndex
CREATE INDEX "Booking_propertyId_status_startDate_idx" ON "Booking"("propertyId", "status", "startDate");

-- CreateIndex
CREATE UNIQUE INDEX "Booking_propertyId_code_key" ON "Booking"("propertyId", "code");

-- CreateIndex
CREATE INDEX "Stay_propertyId_startDate_endDate_idx" ON "Stay"("propertyId", "startDate", "endDate");

-- CreateIndex
CREATE INDEX "Stay_bookingId_idx" ON "Stay"("bookingId");

-- CreateIndex
CREATE INDEX "GuestPayment_bookingId_idx" ON "GuestPayment"("bookingId");

-- AddForeignKey
ALTER TABLE "UnitType" ADD CONSTRAINT "UnitType_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UnitType" ADD CONSTRAINT "UnitType_taxRateId_fkey" FOREIGN KEY ("taxRateId") REFERENCES "TaxRate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Unit" ADD CONSTRAINT "Unit_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Unit" ADD CONSTRAINT "Unit_typeId_fkey" FOREIGN KEY ("typeId") REFERENCES "UnitType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Guest" ADD CONSTRAINT "Guest_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_guestId_fkey" FOREIGN KEY ("guestId") REFERENCES "Guest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Stay" ADD CONSTRAINT "Stay_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Stay" ADD CONSTRAINT "Stay_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GuestPayment" ADD CONSTRAINT "GuestPayment_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------------------------
-- Integrity rules enforced by the database itself (the application also checks, but cannot be the only guard)
-- ---------------------------------------------------------------------------------------------

-- A stay must span at least one night.
ALTER TABLE "Stay" ADD CONSTRAINT "Stay_range_valid" CHECK ("endDate" > "startDate");

-- Overlap-proof: no two ACTIVE stays/blocks of the same unit may share a night. Half-open ranges [start, end),
-- so a check-out day can be the next guest's check-in day. Concurrent inserts are serialised by Postgres.
ALTER TABLE "Stay" ADD CONSTRAINT "Stay_no_overlap"
  EXCLUDE USING gist ("unitId" WITH =, daterange("startDate", "endDate", '[)') WITH &&) WHERE ("active");

-- A booking stay needs a booking and a block must not have one.
ALTER TABLE "Stay" ADD CONSTRAINT "Stay_kind_consistent" CHECK (
  ("kind" = 'BOOKING' AND "bookingId" IS NOT NULL) OR ("kind" = 'BLOCK' AND "bookingId" IS NULL)
);

ALTER TABLE "GuestPayment" ADD CONSTRAINT "GuestPayment_amount_positive" CHECK ("amount" > 0);
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_dates_valid" CHECK ("endDate" > "startDate");
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_guests_valid" CHECK ("adults" >= 1 AND "children" >= 0);
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_final_consistent" CHECK (
  ("finalisedAt" IS NULL AND "finalAmount" IS NULL AND "advanceApplied" IS NULL)
  OR ("finalisedAt" IS NOT NULL AND "finalAmount" IS NOT NULL AND "advanceApplied" IS NOT NULL AND "advanceApplied" >= 0 AND "advanceApplied" <= "finalAmount")
);
ALTER TABLE "UnitType" ADD CONSTRAINT "UnitType_values_valid" CHECK ("baseRate" >= 0 AND "maxOccupancy" >= 1);
