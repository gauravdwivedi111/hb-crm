import { prisma } from '../src/prisma/client.js';
import { quotationService } from '../src/services/quotation.service.js';
import { salesOrderService } from '../src/services/sales-order.service.js';

async function runE2ESalesOrderFlow() {
  console.log('===========================================================');
  console.log('   E2E SALES ORDER & QUOTATION LIFECYCLE TEST SUITE       ');
  console.log('===========================================================');

  // 1. Get an existing admin user
  const admin = await prisma.user.findFirst({
    where: { role: 'ADMIN', isActive: true },
  });
  if (!admin) {
    throw new Error('No active admin user found in database to execute test.');
  }

  // 2. Create test customer
  const uniqueSuffix = Date.now();
  const testPhone = `999${uniqueSuffix.toString().slice(-7)}`;
  const customer = await prisma.customer.create({
    data: {
      name: `Test E2E Buyer ${uniqueSuffix}`,
      phone: testPhone,
      email: `buyer_${uniqueSuffix}@example.com`,
      companyName: 'HB Polymers Private Limited',
      location: 'Mumbai, Maharashtra',
      gstNumber: '27AABCP1234F1Z5',
    },
  });
  console.log(`✔ Step 1: Customer created (${customer.name}, ID: ${customer.id})`);

  // 3. Create test enquiry
  const enquiry = await prisma.enquiry.create({
    data: {
      customerId: customer.id,
      createdById: admin.id,
      assignedToId: admin.id,
      companyName: customer.companyName,
      phone: customer.phone,
      email: customer.email,
      location: customer.location,
      gstNumber: customer.gstNumber,
      source: 'DIRECT_CALL',
      product: 'Waterproofing Membrane & Chemicals',
      status: 'NEW',
    },
  });
  console.log(`✔ Step 2: Enquiry created (ID: ${enquiry.id})`);

  // 4. Create Quotation for enquiry
  const adminUser = { userId: admin.id, role: admin.role, email: admin.email };
  const quote = await quotationService.createQuotation(adminUser, enquiry.id, {
    customerGstin: customer.gstNumber || undefined,
    billingAddress: 'Plot 42, MIDC Industrial Area, Mumbai',
    shippingAddress: 'Plot 42, MIDC Industrial Area, Mumbai',
    paymentTerms: '50% Advance, Balance on delivery',
    deliveryTerms: 'Ex-factory Mumbai within 7 days',
    validityDays: 30,
    items: [
      {
        description: 'Pidifin 2K Waterproofing Slurry (50 KG Bag)',
        quantity: 10,
        unit: 'BAG',
        rate: 2500,
        gstRate: 18,
        hsnCode: '32149000',
      },
      {
        description: 'Dr. Fixit Fastflex Elastic Polymer (20 KG)',
        quantity: 5,
        unit: 'BUCKET',
        rate: 4200,
        gstRate: 18,
        hsnCode: '32149000',
      },
    ],
  });
  console.log(`✔ Step 3: Quotation generated (Quote #: ${quote.quotationNumber}, Total: ₹${quote.totalAmount})`);

  // Verify tax breakdown
  if (quote.cgst === null || quote.sgst === null || quote.cgst <= 0) {
    throw new Error('Intra-state GST was not calculated correctly on quotation.');
  }
  console.log(`  Subtotal: ₹${quote.subtotal}, CGST: ₹${quote.cgst}, SGST: ₹${quote.sgst}, Total: ₹${quote.totalAmount}`);

  // 5. Generate Sales Order from Quotation
  const salesOrder = await salesOrderService.createSalesOrder(adminUser, {
    customerId: customer.id,
    customerPhone: customer.phone,
    customerName: customer.name,
    companyName: customer.companyName || undefined,
    enquiryId: enquiry.id,
    quotationId: quote.id,
    customerPoNumber: `PO-E2E-${uniqueSuffix}`,
    customerPoDate: new Date().toISOString(),
    paymentTerms: '50% Advance via NEFT',
    transporterName: 'V-Trans Logistics',
    notes: 'Urgent site delivery required before monsoon onset',
  });
  console.log(`✔ Step 4: Sales Order created from Quotation (Order #: ${salesOrder.orderNumber})`);

  // Verify mappings
  if (salesOrder.quotationId !== quote.id || salesOrder.enquiryId !== enquiry.id) {
    throw new Error('Sales Order is not correctly linked to Quotation or Enquiry.');
  }
  console.log(`✔ Step 5: Bidirectional links verified (Enquiry ID: ${salesOrder.enquiryId}, Quote ID: ${salesOrder.quotationId})`);

  // 6. Update Status lifecycle
  const updatedPacking = await salesOrderService.updateSalesOrderStatus(adminUser, salesOrder.id, {
    status: 'IN_PACKING',
  });
  if (updatedPacking.status !== 'IN_PACKING') {
    throw new Error('Status update to IN_PACKING failed');
  }
  console.log(`✔ Step 6: Status updated to IN_PACKING`);

  const updatedDispatch = await salesOrderService.updateDispatchDetails(adminUser, salesOrder.id, {
    transporterName: 'V-Trans Logistics India Ltd',
    lrNumber: 'LR-987654321',
    vehicleNumber: 'MH-04-AB-1234',
    ewayBillNumber: 'EWB-271234567890',
    markDispatched: true,
  });
  if (updatedDispatch.status !== 'DISPATCHED' || !updatedDispatch.lrNumber) {
    throw new Error('Dispatch update failed or status did not transition to DISPATCHED');
  }
  console.log(`✔ Step 7: Order dispatched with LR Number (${updatedDispatch.lrNumber}) & Vehicle (${updatedDispatch.vehicleNumber})`);

  // 7. Update Payment
  const updatedPayment = await salesOrderService.updatePaymentDetails(adminUser, salesOrder.id, {
    paymentStatus: 'FULLY_PAID',
    advanceAmount: Number(salesOrder.totalAmount || 50000),
    paymentReference: 'UTR-HDFC-9911223344',
  });
  if (updatedPayment.paymentStatus !== 'FULLY_PAID' || Number(updatedPayment.balanceAmount) !== 0) {
    throw new Error('Payment status update failed or balance amount is not 0');
  }
  console.log(`✔ Step 8: Payment recorded: FULLY_PAID (Balance: ₹${updatedPayment.balanceAmount}, Ref: ${updatedPayment.paymentReference})`);

  // 8. Confirm bidirectional enquiry query
  const enquiryCheck = await prisma.enquiry.findUnique({
    where: { id: enquiry.id },
    include: {
      quotations: true,
      salesOrders: true,
    },
  });
  if (
    !enquiryCheck?.quotations.some((q) => q.id === quote.id) ||
    !enquiryCheck?.salesOrders.some((so) => so.id === salesOrder.id)
  ) {
    throw new Error('Enquiry relationship query did not return quotation or sales order');
  }
  console.log(`✔ Step 9: Enquiry verified to have both Quotation and Sales Order in Prisma relationships`);

  // 9. Clean up test records (Enquiry and Activity are append-only audit records)
  await prisma.salesOrder.delete({ where: { id: salesOrder.id } });
  await prisma.quotation.delete({ where: { id: quote.id } });
  console.log(`✔ Step 10: Cleaned up test sales order and quotation successfully`);

  console.log('===========================================================');
  console.log('🎉 E2E SALES ORDER & QUOTATION LIFECYCLE TEST 100% PASSED!');
  console.log('===========================================================');
}

runE2ESalesOrderFlow()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error('FATAL E2E ERROR:', e);
    process.exit(1);
  });
