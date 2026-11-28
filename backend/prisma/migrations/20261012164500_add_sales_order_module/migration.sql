-- CreateEnum
DO $$ BEGIN
    CREATE TYPE "SalesOrderStatus" AS ENUM ('DRAFT', 'CONFIRMED', 'IN_PACKING', 'PARTIALLY_DISPATCHED', 'DISPATCHED', 'DELIVERED', 'CANCELLED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- CreateEnum
DO $$ BEGIN
    CREATE TYPE "PaymentStatus" AS ENUM ('UNPAID', 'ADVANCE_RECEIVED', 'PARTIALLY_PAID', 'FULLY_PAID');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- AlterEnum
ALTER TYPE "ActivityType" ADD VALUE IF NOT EXISTS 'SALES_ORDER_CREATED';

-- CreateTable
CREATE TABLE IF NOT EXISTS "SalesOrder" (
    "id" TEXT NOT NULL,
    "orderNumber" TEXT,
    "enquiryId" TEXT,
    "quotationId" TEXT,
    "customerId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "status" "SalesOrderStatus" NOT NULL DEFAULT 'CONFIRMED',
    "paymentStatus" "PaymentStatus" NOT NULL DEFAULT 'UNPAID',
    "customerPoNumber" TEXT,
    "customerPoDate" TIMESTAMP(3),
    "customerName" TEXT,
    "customerPhone" TEXT,
    "companyName" TEXT,
    "billingAddress" TEXT,
    "shippingAddress" TEXT,
    "customerGstin" TEXT,
    "subtotal" DECIMAL(65,30),
    "taxAmount" DECIMAL(65,30),
    "totalAmount" DECIMAL(65,30),
    "advanceAmount" DECIMAL(65,30) DEFAULT 0,
    "balanceAmount" DECIMAL(65,30),
    "paymentTerms" TEXT,
    "paymentReference" TEXT,
    "items" JSONB,
    "transporterName" TEXT,
    "lrNumber" TEXT,
    "vehicleNumber" TEXT,
    "ewayBillNumber" TEXT,
    "expectedDeliveryDate" TIMESTAMP(3),
    "dispatchedAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalesOrder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "SalesOrder_orderNumber_key" ON "SalesOrder"("orderNumber");
CREATE INDEX IF NOT EXISTS "SalesOrder_orderNumber_idx" ON "SalesOrder"("orderNumber");
CREATE INDEX IF NOT EXISTS "SalesOrder_customerId_idx" ON "SalesOrder"("customerId");
CREATE INDEX IF NOT EXISTS "SalesOrder_enquiryId_idx" ON "SalesOrder"("enquiryId");
CREATE INDEX IF NOT EXISTS "SalesOrder_quotationId_idx" ON "SalesOrder"("quotationId");
CREATE INDEX IF NOT EXISTS "SalesOrder_status_idx" ON "SalesOrder"("status");
CREATE INDEX IF NOT EXISTS "SalesOrder_paymentStatus_idx" ON "SalesOrder"("paymentStatus");
CREATE INDEX IF NOT EXISTS "SalesOrder_createdById_idx" ON "SalesOrder"("createdById");

-- AddForeignKey
DO $$ BEGIN
    ALTER TABLE "SalesOrder" ADD CONSTRAINT "SalesOrder_enquiryId_fkey" FOREIGN KEY ("enquiryId") REFERENCES "Enquiry"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    ALTER TABLE "SalesOrder" ADD CONSTRAINT "SalesOrder_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "Quotation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    ALTER TABLE "SalesOrder" ADD CONSTRAINT "SalesOrder_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    ALTER TABLE "SalesOrder" ADD CONSTRAINT "SalesOrder_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;
