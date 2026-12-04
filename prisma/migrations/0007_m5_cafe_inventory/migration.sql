-- CreateEnum
CREATE TYPE "OpexCategory" AS ENUM ('RENT', 'UTILITIES', 'REPAIRS_MAINTENANCE', 'SUPPLIES', 'MARKETING', 'OTHER');

-- CreateEnum
CREATE TYPE "StockMovementKind" AS ENUM ('PURCHASE', 'SALE', 'WASTAGE', 'COUNT', 'VOID');

-- AlterTable
ALTER TABLE "Property" ADD COLUMN     "cafeSeq" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "OperatingExpense" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "category" "OpexCategory" NOT NULL,
    "description" TEXT NOT NULL,
    "vendor" TEXT,
    "reference" TEXT,
    "notes" TEXT,
    "enteredAmount" DECIMAL(14,2) NOT NULL,
    "priceBasis" "PriceBasis" NOT NULL DEFAULT 'EXCLUSIVE',
    "supply" "SupplyType" NOT NULL DEFAULT 'INTRA_STATE',
    "taxRateId" TEXT,
    "ratePercent" DECIMAL(7,3) NOT NULL DEFAULT 0,
    "treatment" "TaxTreatment" NOT NULL DEFAULT 'NON_GST',
    "taxable" DECIMAL(14,2) NOT NULL,
    "cgst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "sgst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "igst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "totalTax" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "gross" DECIMAL(14,2) NOT NULL,
    "itcEligible" BOOLEAN NOT NULL DEFAULT false,
    "paymentAccountId" TEXT NOT NULL,
    "paymentMethod" "PaymentMethod" NOT NULL,
    "transactionId" TEXT,
    "voidedAt" TIMESTAMP(3),
    "voidedById" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OperatingExpense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryItem" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'General',
    "reorderLevel" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "onHand" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "stockValue" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "lastCost" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InventoryItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockMovement" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "kind" "StockMovementKind" NOT NULL,
    "date" DATE NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "value" DECIMAL(14,2) NOT NULL,
    "sourceType" TEXT,
    "sourceId" TEXT,
    "notes" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Purchase" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "supplier" TEXT NOT NULL,
    "invoiceNo" TEXT,
    "notes" TEXT,
    "taxable" DECIMAL(14,2) NOT NULL,
    "totalTax" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "gross" DECIMAL(14,2) NOT NULL,
    "itcEligible" BOOLEAN NOT NULL DEFAULT false,
    "paymentAccountId" TEXT NOT NULL,
    "paymentMethod" "PaymentMethod" NOT NULL,
    "transactionId" TEXT,
    "voidedAt" TIMESTAMP(3),
    "voidedById" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Purchase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseLine" (
    "id" TEXT NOT NULL,
    "purchaseId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "enteredAmount" DECIMAL(14,2) NOT NULL,
    "priceBasis" "PriceBasis" NOT NULL DEFAULT 'EXCLUSIVE',
    "supply" "SupplyType" NOT NULL DEFAULT 'INTRA_STATE',
    "taxRateId" TEXT,
    "ratePercent" DECIMAL(7,3) NOT NULL DEFAULT 0,
    "treatment" "TaxTreatment" NOT NULL DEFAULT 'NON_GST',
    "taxable" DECIMAL(14,2) NOT NULL,
    "cgst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "sgst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "igst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "totalTax" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "gross" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "PurchaseLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MenuItem" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'Food',
    "price" DECIMAL(12,2) NOT NULL,
    "priceBasis" "PriceBasis" NOT NULL DEFAULT 'INCLUSIVE',
    "taxRateId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MenuItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecipeLine" (
    "id" TEXT NOT NULL,
    "menuItemId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,

    CONSTRAINT "RecipeLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CafeSale" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "paymentAccountId" TEXT NOT NULL,
    "paymentMethod" "PaymentMethod" NOT NULL,
    "note" TEXT,
    "taxable" DECIMAL(14,2) NOT NULL,
    "totalTax" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "gross" DECIMAL(14,2) NOT NULL,
    "costOfGoods" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "transactionId" TEXT,
    "voidedAt" TIMESTAMP(3),
    "voidedById" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CafeSale_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CafeSaleLine" (
    "id" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "menuItemId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" DECIMAL(12,2) NOT NULL,
    "priceBasis" "PriceBasis" NOT NULL,
    "supply" "SupplyType" NOT NULL DEFAULT 'INTRA_STATE',
    "taxRateId" TEXT,
    "ratePercent" DECIMAL(7,3) NOT NULL DEFAULT 0,
    "treatment" "TaxTreatment" NOT NULL DEFAULT 'NON_GST',
    "taxable" DECIMAL(14,2) NOT NULL,
    "cgst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "sgst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "igst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "totalTax" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "gross" DECIMAL(14,2) NOT NULL,
    "costOfGoods" DECIMAL(14,2) NOT NULL DEFAULT 0,

    CONSTRAINT "CafeSaleLine_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OperatingExpense_propertyId_date_idx" ON "OperatingExpense"("propertyId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryItem_propertyId_name_key" ON "InventoryItem"("propertyId", "name");

-- CreateIndex
CREATE INDEX "StockMovement_propertyId_date_idx" ON "StockMovement"("propertyId", "date");

-- CreateIndex
CREATE INDEX "StockMovement_itemId_date_idx" ON "StockMovement"("itemId", "date");

-- CreateIndex
CREATE INDEX "StockMovement_sourceType_sourceId_idx" ON "StockMovement"("sourceType", "sourceId");

-- CreateIndex
CREATE INDEX "Purchase_propertyId_date_idx" ON "Purchase"("propertyId", "date");

-- CreateIndex
CREATE INDEX "PurchaseLine_purchaseId_idx" ON "PurchaseLine"("purchaseId");

-- CreateIndex
CREATE UNIQUE INDEX "MenuItem_propertyId_name_key" ON "MenuItem"("propertyId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "RecipeLine_menuItemId_itemId_key" ON "RecipeLine"("menuItemId", "itemId");

-- CreateIndex
CREATE INDEX "CafeSale_propertyId_date_idx" ON "CafeSale"("propertyId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "CafeSale_propertyId_code_key" ON "CafeSale"("propertyId", "code");

-- CreateIndex
CREATE INDEX "CafeSaleLine_saleId_idx" ON "CafeSaleLine"("saleId");

-- CreateIndex
CREATE INDEX "CafeSaleLine_menuItemId_idx" ON "CafeSaleLine"("menuItemId");

-- AddForeignKey
ALTER TABLE "OperatingExpense" ADD CONSTRAINT "OperatingExpense_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperatingExpense" ADD CONSTRAINT "OperatingExpense_taxRateId_fkey" FOREIGN KEY ("taxRateId") REFERENCES "TaxRate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryItem" ADD CONSTRAINT "InventoryItem_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseLine" ADD CONSTRAINT "PurchaseLine_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "Purchase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseLine" ADD CONSTRAINT "PurchaseLine_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseLine" ADD CONSTRAINT "PurchaseLine_taxRateId_fkey" FOREIGN KEY ("taxRateId") REFERENCES "TaxRate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuItem" ADD CONSTRAINT "MenuItem_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuItem" ADD CONSTRAINT "MenuItem_taxRateId_fkey" FOREIGN KEY ("taxRateId") REFERENCES "TaxRate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecipeLine" ADD CONSTRAINT "RecipeLine_menuItemId_fkey" FOREIGN KEY ("menuItemId") REFERENCES "MenuItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecipeLine" ADD CONSTRAINT "RecipeLine_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CafeSale" ADD CONSTRAINT "CafeSale_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CafeSaleLine" ADD CONSTRAINT "CafeSaleLine_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "CafeSale"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CafeSaleLine" ADD CONSTRAINT "CafeSaleLine_menuItemId_fkey" FOREIGN KEY ("menuItemId") REFERENCES "MenuItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Milestone 5 integrity rules (enforced by the database, not just the app)
-- ---------------------------------------------------------------------------
ALTER TABLE "OperatingExpense" ADD CONSTRAINT "OperatingExpense_amounts_valid" CHECK ("enteredAmount" > 0 AND "gross" > 0 AND "taxable" >= 0 AND "totalTax" >= 0 AND "gross" = "taxable" + "totalTax");
ALTER TABLE "PurchaseLine" ADD CONSTRAINT "PurchaseLine_amounts_valid" CHECK ("quantity" > 0 AND "gross" > 0 AND "taxable" >= 0 AND "totalTax" >= 0 AND "gross" = "taxable" + "totalTax");
ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_amounts_valid" CHECK ("gross" > 0 AND "gross" = "taxable" + "totalTax");
ALTER TABLE "MenuItem" ADD CONSTRAINT "MenuItem_price_valid" CHECK ("price" > 0);
ALTER TABLE "RecipeLine" ADD CONSTRAINT "RecipeLine_quantity_positive" CHECK ("quantity" > 0);
ALTER TABLE "CafeSaleLine" ADD CONSTRAINT "CafeSaleLine_amounts_valid" CHECK ("quantity" > 0 AND "gross" >= 0 AND "taxable" >= 0 AND "totalTax" >= 0 AND "gross" = "taxable" + "totalTax");
ALTER TABLE "CafeSale" ADD CONSTRAINT "CafeSale_amounts_valid" CHECK ("gross" >= 0 AND "gross" = "taxable" + "totalTax" AND "costOfGoods" >= 0);
ALTER TABLE "InventoryItem" ADD CONSTRAINT "InventoryItem_reorder_valid" CHECK ("reorderLevel" >= 0);

-- Stock history is append-only: a correction is a new movement, never an edit.
CREATE OR REPLACE FUNCTION raahi_forbid_stock_movement_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'StockMovement rows are append-only; record a correcting movement instead';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "StockMovement_append_only" BEFORE UPDATE OR DELETE ON "StockMovement" FOR EACH ROW EXECUTE FUNCTION raahi_forbid_stock_movement_change();
