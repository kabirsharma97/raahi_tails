-- CreateEnum
CREATE TYPE "Tri" AS ENUM ('YES', 'NO', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "ConditionRating" AS ENUM ('EXCELLENT', 'GOOD', 'FAIR', 'POOR', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "CandidateStatus" AS ENUM ('PROSPECT', 'SHORTLISTED', 'NEGOTIATING', 'SELECTED', 'REJECTED');

-- CreateEnum
CREATE TYPE "FlagSeverity" AS ENUM ('CRITICAL', 'WARNING');

-- CreateEnum
CREATE TYPE "FundingKind" AS ENUM ('OWNER_CONTRIBUTION', 'PARTNER_CONTRIBUTION', 'PERSONAL_CAPITAL_ALLOCATION', 'LOAN', 'OTHER');

-- CreateEnum
CREATE TYPE "SetupCategory" AS ENUM ('SECURITY_DEPOSIT', 'RENT_ADVANCE', 'RENOVATION', 'FURNITURE', 'BEDS_MATTRESSES', 'KITCHEN_EQUIPMENT', 'ELECTRICAL', 'PLUMBING', 'INTERNET_CCTV', 'LEGAL_PROFESSIONAL', 'LICENCES_REGISTRATIONS', 'BRANDING_SIGNAGE', 'INITIAL_INVENTORY', 'MARKETING', 'CONTINGENCY');

-- CreateEnum
CREATE TYPE "AccountingClass" AS ENUM ('DEPOSIT_ASSET', 'PREPAID_ASSET', 'FIXED_ASSET', 'INVENTORY_ASSET', 'EXPENSE');

-- CreateEnum
CREATE TYPE "AccountType" AS ENUM ('ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE');

-- CreateEnum
CREATE TYPE "PaymentKind" AS ENUM ('CASH', 'BANK', 'UPI');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'BANK_TRANSFER', 'UPI', 'CARD', 'CHEQUE', 'OTHER');

-- CreateEnum
CREATE TYPE "TaxTreatment" AS ENUM ('TAXABLE', 'EXEMPT', 'NIL_RATED', 'ZERO_RATED', 'NON_GST');

-- CreateEnum
CREATE TYPE "SupplyType" AS ENUM ('INTRA_STATE', 'INTER_STATE');

-- CreateEnum
CREATE TYPE "PriceBasis" AS ENUM ('EXCLUSIVE', 'INCLUSIVE');

-- CreateEnum
CREATE TYPE "RentFrequency" AS ENUM ('MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'YEARLY');

-- CreateEnum
CREATE TYPE "LeaseStatus" AS ENUM ('DRAFT', 'ACTIVE', 'EXPIRED', 'TERMINATED');

-- CreateEnum
CREATE TYPE "ClauseStatus" AS ENUM ('NOT_REVIEWED', 'PRESENT', 'ABSENT', 'NEEDS_NEGOTIATION', 'NOT_APPLICABLE');

-- CreateEnum
CREATE TYPE "ComplianceCategory" AS ENUM ('TOURISM_REGISTRATION', 'ACCOMMODATION_CLASSIFICATION', 'FSSAI', 'LOCAL_BODY', 'BUILDING_APPROVAL', 'FIRE_SAFETY', 'POLLUTION_CONTROL', 'GST', 'SHOPS_LABOUR', 'INSURANCE', 'ELECTRICAL_SAFETY', 'GENERATOR_MAINTENANCE', 'EMPLOYEE_DOCUMENTATION', 'GUEST_RECORDS', 'OTHER');

-- CreateEnum
CREATE TYPE "ComplianceStatus" AS ENUM ('NOT_STARTED', 'DOCUMENTS_REQUIRED', 'APPLICATION_SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'RENEWAL_DUE', 'EXPIRED', 'NOT_APPLICABLE');

-- CreateEnum
CREATE TYPE "Applicability" AS ENUM ('REQUIRED', 'TO_CONFIRM', 'NOT_APPLICABLE');

-- CreateEnum
CREATE TYPE "ReminderStatus" AS ENUM ('PENDING', 'DONE', 'DISMISSED');

-- AlterTable
ALTER TABLE "Property" ADD COLUMN     "remindersSyncedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "Attachment" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "docType" TEXT,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Attachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Reminder" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "dueDate" DATE NOT NULL,
    "remindOn" DATE NOT NULL,
    "status" "ReminderStatus" NOT NULL DEFAULT 'PENDING',
    "dedupeKey" TEXT NOT NULL,
    "resolvedAt" TIMESTAMP(3),
    "resolvedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Reminder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CandidateProperty" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "status" "CandidateStatus" NOT NULL DEFAULT 'PROSPECT',
    "name" TEXT NOT NULL,
    "location" TEXT,
    "district" TEXT,
    "mapsUrl" TEXT,
    "latitude" DECIMAL(9,6),
    "longitude" DECIMAL(9,6),
    "contactName" TEXT,
    "contactRole" TEXT,
    "contactPhone" TEXT,
    "contactEmail" TEXT,
    "askingMonthlyRent" DECIMAL(14,2),
    "securityDeposit" DECIMAL(14,2),
    "brokerage" DECIMAL(14,2),
    "advanceRentMonths" DECIMAL(5,2),
    "leaseDurationMonths" INTEGER,
    "lockInMonths" INTEGER,
    "noticePeriodMonths" INTEGER,
    "annualEscalationPct" DECIMAL(7,3),
    "estimatedSetupCost" DECIMAL(14,2),
    "privateRooms" INTEGER,
    "apartments" INTEGER,
    "dormitories" INTEGER,
    "dormBeds" INTEGER,
    "bathrooms" INTEGER,
    "restaurantAreaSqft" INTEGER,
    "terrace" "Tri" NOT NULL DEFAULT 'UNKNOWN',
    "restaurantSeats" INTEGER,
    "parkingCapacity" INTEGER,
    "generatorKva" DECIMAL(7,1),
    "water" "Tri" NOT NULL DEFAULT 'UNKNOWN',
    "internet" "Tri" NOT NULL DEFAULT 'UNKNOWN',
    "existingFurniture" TEXT,
    "existingKitchenEquipment" TEXT,
    "condition" "ConditionRating" NOT NULL DEFAULT 'UNKNOWN',
    "tourismRegistrationClaim" "Tri" NOT NULL DEFAULT 'UNKNOWN',
    "tourismRegistrationNotes" TEXT,
    "buildingApprovalsClaim" "Tri" NOT NULL DEFAULT 'UNKNOWN',
    "buildingApprovalsNotes" TEXT,
    "ownerReasonForLeasing" TEXT,
    "notes" TEXT,
    "docsNotApplicable" TEXT[],
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "CandidateProperty_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScoreCriterion" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT,
    "weight" DECIMAL(6,2) NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ScoreCriterion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CandidateScore" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "criterionId" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "rationale" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CandidateScore_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RedFlag" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "severity" "FlagSeverity" NOT NULL,
    "title" TEXT NOT NULL,
    "detail" TEXT,
    "resolved" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RedFlag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Account" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "AccountType" NOT NULL,
    "paymentKind" "PaymentKind",
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Transaction" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "description" TEXT NOT NULL,
    "reference" TEXT,
    "paymentMethod" "PaymentMethod",
    "source" TEXT NOT NULL,
    "sourceId" TEXT,
    "reversalOfId" TEXT,
    "notes" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Transaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TransactionLine" (
    "id" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "debit" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "credit" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "memo" TEXT,

    CONSTRAINT "TransactionLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaxRate" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "ratePercent" DECIMAL(7,3) NOT NULL,
    "treatment" "TaxTreatment" NOT NULL DEFAULT 'TAXABLE',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TaxRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Partner" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "agreementNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Partner_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FundingSource" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "kind" "FundingKind" NOT NULL,
    "partnerId" TEXT,
    "label" TEXT NOT NULL,
    "committedAmount" DECIMAL(14,2) NOT NULL,
    "expectedDate" DATE,
    "personalNote" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "FundingSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Loan" (
    "id" TEXT NOT NULL,
    "fundingSourceId" TEXT NOT NULL,
    "lender" TEXT NOT NULL,
    "annualInterestPct" DECIMAL(7,3) NOT NULL,
    "tenureMonths" INTEGER NOT NULL,
    "firstEmiDate" DATE,

    CONSTRAINT "Loan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FundingReceipt" (
    "id" TEXT NOT NULL,
    "fundingSourceId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "accountId" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "voidedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FundingReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SetupBudgetLine" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "category" "SetupCategory" NOT NULL,
    "plannedAmount" DECIMAL(14,2) NOT NULL,
    "notes" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SetupBudgetLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SetupExpense" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "category" "SetupCategory" NOT NULL,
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
    "accountingClass" "AccountingClass" NOT NULL,
    "paymentAccountId" TEXT NOT NULL,
    "paymentMethod" "PaymentMethod" NOT NULL,
    "transactionId" TEXT,
    "voidedAt" TIMESTAMP(3),
    "voidedById" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SetupExpense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FixedAsset" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "setupExpenseId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" "SetupCategory" NOT NULL,
    "cost" DECIMAL(14,2) NOT NULL,
    "salvageValue" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "usefulLifeMonths" INTEGER NOT NULL,
    "inServiceDate" DATE,
    "voidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FixedAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Lease" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "candidateId" TEXT,
    "status" "LeaseStatus" NOT NULL DEFAULT 'DRAFT',
    "landlordName" TEXT NOT NULL,
    "landlordPhone" TEXT,
    "landlordEmail" TEXT,
    "landlordAddress" TEXT,
    "premises" TEXT,
    "monthlyRent" DECIMAL(14,2) NOT NULL,
    "securityDeposit" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "rentFrequency" "RentFrequency" NOT NULL DEFAULT 'MONTHLY',
    "rentDueDay" INTEGER NOT NULL DEFAULT 5,
    "commencementDate" DATE NOT NULL,
    "expiryDate" DATE NOT NULL,
    "lockInMonths" INTEGER NOT NULL DEFAULT 0,
    "noticePeriodMonths" INTEGER NOT NULL DEFAULT 0,
    "escalationPct" DECIMAL(7,3) NOT NULL DEFAULT 0,
    "escalationEveryMonths" INTEGER NOT NULL DEFAULT 12,
    "escalationClause" TEXT,
    "renewalOptions" TEXT,
    "permittedActivities" TEXT,
    "terminationClauses" TEXT,
    "disasterClauses" TEXT,
    "depositRefundConditions" TEXT,
    "notes" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Lease_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeaseClauseCheck" (
    "id" TEXT NOT NULL,
    "leaseId" TEXT NOT NULL,
    "clauseKey" TEXT NOT NULL,
    "status" "ClauseStatus" NOT NULL DEFAULT 'NOT_REVIEWED',
    "reference" TEXT,
    "notes" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeaseClauseCheck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ComplianceItem" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" "ComplianceCategory" NOT NULL,
    "authority" TEXT,
    "registrationNumber" TEXT,
    "issueDate" DATE,
    "expiryDate" DATE,
    "nextInspectionDate" DATE,
    "inspectionEveryMonths" INTEGER,
    "responsiblePerson" TEXT,
    "status" "ComplianceStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "applicability" "Applicability" NOT NULL DEFAULT 'TO_CONFIRM',
    "renewalInstructions" TEXT,
    "notes" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "ComplianceItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecurringTask" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "area" TEXT,
    "everyMonths" INTEGER NOT NULL,
    "nextDueDate" DATE NOT NULL,
    "lastDoneDate" DATE,
    "responsible" TEXT,
    "notes" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RecurringTask_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Attachment_storageKey_key" ON "Attachment"("storageKey");

-- CreateIndex
CREATE INDEX "Attachment_entityType_entityId_idx" ON "Attachment"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "Attachment_propertyId_idx" ON "Attachment"("propertyId");

-- CreateIndex
CREATE UNIQUE INDEX "Reminder_dedupeKey_key" ON "Reminder"("dedupeKey");

-- CreateIndex
CREATE INDEX "Reminder_propertyId_status_remindOn_idx" ON "Reminder"("propertyId", "status", "remindOn");

-- CreateIndex
CREATE INDEX "Reminder_sourceType_sourceId_idx" ON "Reminder"("sourceType", "sourceId");

-- CreateIndex
CREATE INDEX "CandidateProperty_propertyId_status_idx" ON "CandidateProperty"("propertyId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ScoreCriterion_propertyId_key_key" ON "ScoreCriterion"("propertyId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "CandidateScore_candidateId_criterionId_key" ON "CandidateScore"("candidateId", "criterionId");

-- CreateIndex
CREATE INDEX "RedFlag_candidateId_idx" ON "RedFlag"("candidateId");

-- CreateIndex
CREATE UNIQUE INDEX "Account_propertyId_code_key" ON "Account"("propertyId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "Transaction_reversalOfId_key" ON "Transaction"("reversalOfId");

-- CreateIndex
CREATE INDEX "Transaction_propertyId_date_idx" ON "Transaction"("propertyId", "date");

-- CreateIndex
CREATE INDEX "Transaction_source_sourceId_idx" ON "Transaction"("source", "sourceId");

-- CreateIndex
CREATE INDEX "TransactionLine_transactionId_idx" ON "TransactionLine"("transactionId");

-- CreateIndex
CREATE INDEX "TransactionLine_accountId_idx" ON "TransactionLine"("accountId");

-- CreateIndex
CREATE UNIQUE INDEX "TaxRate_propertyId_name_key" ON "TaxRate"("propertyId", "name");

-- CreateIndex
CREATE INDEX "FundingSource_propertyId_idx" ON "FundingSource"("propertyId");

-- CreateIndex
CREATE UNIQUE INDEX "Loan_fundingSourceId_key" ON "Loan"("fundingSourceId");

-- CreateIndex
CREATE UNIQUE INDEX "FundingReceipt_transactionId_key" ON "FundingReceipt"("transactionId");

-- CreateIndex
CREATE INDEX "FundingReceipt_fundingSourceId_idx" ON "FundingReceipt"("fundingSourceId");

-- CreateIndex
CREATE UNIQUE INDEX "SetupBudgetLine_propertyId_category_key" ON "SetupBudgetLine"("propertyId", "category");

-- CreateIndex
CREATE INDEX "SetupExpense_propertyId_date_idx" ON "SetupExpense"("propertyId", "date");

-- CreateIndex
CREATE INDEX "SetupExpense_propertyId_category_idx" ON "SetupExpense"("propertyId", "category");

-- CreateIndex
CREATE UNIQUE INDEX "FixedAsset_setupExpenseId_key" ON "FixedAsset"("setupExpenseId");

-- CreateIndex
CREATE INDEX "FixedAsset_propertyId_idx" ON "FixedAsset"("propertyId");

-- CreateIndex
CREATE INDEX "Lease_propertyId_status_idx" ON "Lease"("propertyId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "LeaseClauseCheck_leaseId_clauseKey_key" ON "LeaseClauseCheck"("leaseId", "clauseKey");

-- CreateIndex
CREATE INDEX "ComplianceItem_propertyId_category_idx" ON "ComplianceItem"("propertyId", "category");

-- CreateIndex
CREATE INDEX "RecurringTask_propertyId_active_idx" ON "RecurringTask"("propertyId", "active");

-- AddForeignKey
ALTER TABLE "Attachment" ADD CONSTRAINT "Attachment_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reminder" ADD CONSTRAINT "Reminder_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateProperty" ADD CONSTRAINT "CandidateProperty_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScoreCriterion" ADD CONSTRAINT "ScoreCriterion_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateScore" ADD CONSTRAINT "CandidateScore_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "CandidateProperty"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateScore" ADD CONSTRAINT "CandidateScore_criterionId_fkey" FOREIGN KEY ("criterionId") REFERENCES "ScoreCriterion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RedFlag" ADD CONSTRAINT "RedFlag_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "CandidateProperty"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Account" ADD CONSTRAINT "Account_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_reversalOfId_fkey" FOREIGN KEY ("reversalOfId") REFERENCES "Transaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransactionLine" ADD CONSTRAINT "TransactionLine_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransactionLine" ADD CONSTRAINT "TransactionLine_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaxRate" ADD CONSTRAINT "TaxRate_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Partner" ADD CONSTRAINT "Partner_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FundingSource" ADD CONSTRAINT "FundingSource_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FundingSource" ADD CONSTRAINT "FundingSource_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "Partner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Loan" ADD CONSTRAINT "Loan_fundingSourceId_fkey" FOREIGN KEY ("fundingSourceId") REFERENCES "FundingSource"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FundingReceipt" ADD CONSTRAINT "FundingReceipt_fundingSourceId_fkey" FOREIGN KEY ("fundingSourceId") REFERENCES "FundingSource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SetupBudgetLine" ADD CONSTRAINT "SetupBudgetLine_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SetupExpense" ADD CONSTRAINT "SetupExpense_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SetupExpense" ADD CONSTRAINT "SetupExpense_taxRateId_fkey" FOREIGN KEY ("taxRateId") REFERENCES "TaxRate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FixedAsset" ADD CONSTRAINT "FixedAsset_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FixedAsset" ADD CONSTRAINT "FixedAsset_setupExpenseId_fkey" FOREIGN KEY ("setupExpenseId") REFERENCES "SetupExpense"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lease" ADD CONSTRAINT "Lease_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeaseClauseCheck" ADD CONSTRAINT "LeaseClauseCheck_leaseId_fkey" FOREIGN KEY ("leaseId") REFERENCES "Lease"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComplianceItem" ADD CONSTRAINT "ComplianceItem_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecurringTask" ADD CONSTRAINT "RecurringTask_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;

