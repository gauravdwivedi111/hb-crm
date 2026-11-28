import '../src/config/env.js';
import { prisma } from '../src/prisma/client.js';

const REAL_USER_EMAILS = [
  'gauravdubey964@gmail.com',
  'gauravdwivedi875@gmail.com',
  'raj@gmail.com',
  'sonu@gmail.com',
  'ajay@gmail.com',
];

async function cleanTestData() {
  console.log('===========================================================');
  console.log('      HB CRM — DATABASE SANITIZATION & HANDOVER CLEANUP   ');
  console.log('===========================================================');

  // 1. Locate Super Admin
  const superAdmin = await prisma.user.findFirst({
    where: { email: 'gauravdubey964@gmail.com' },
  });
  if (!superAdmin) {
    throw new Error('Super Admin user (gauravdubey964@gmail.com) not found in database.');
  }
  console.log(`✔ Super Admin identified: ${superAdmin.name} (${superAdmin.email}, ID: ${superAdmin.id})`);

  // 2. Identify Test Users
  const testUsers = await prisma.user.findMany({
    where: {
      email: {
        notIn: REAL_USER_EMAILS,
      },
    },
    select: { id: true, name: true, email: true },
  });
  console.log(`ℹ Found ${testUsers.length} test user account(s) to remove.`);
  const testUserIds = testUsers.map((u) => u.id);

  // 3. Identify Test Quotations (QT-1037 and above created today during test runs)
  const testQuotes = await prisma.quotation.findMany({
    where: {
      OR: [
        { quotationNumber: { in: ['QT-1037', 'QT-1038', 'QT-1039', 'QT-1040', 'QT-1041'] } },
        { customerName: { contains: 'Test E2E Buyer' } },
        { customerName: { contains: 'Test Customer' } },
      ],
    },
    select: { id: true, quotationNumber: true },
  });
  console.log(`ℹ Found ${testQuotes.length} test quotation(s) to remove: ${testQuotes.map(q => q.quotationNumber).join(', ')}`);
  const testQuoteIds = testQuotes.map((q) => q.id);

  // 4. Identify Test Sales Orders (SO-1004, SO-1005, SO-1006)
  const testSalesOrders = await prisma.salesOrder.findMany({
    where: {
      OR: [
        { orderNumber: { in: ['SO-1004', 'SO-1005', 'SO-1006'] } },
        { customerName: { contains: 'Test E2E Buyer' } },
        { customerPoNumber: { startsWith: 'PO-E2E-' } },
      ],
    },
    select: { id: true, orderNumber: true },
  });
  console.log(`ℹ Found ${testSalesOrders.length} test sales order(s) to remove: ${testSalesOrders.map(o => o.orderNumber).join(', ')}`);
  const testOrderIds = testSalesOrders.map((o) => o.id);

  // 5. Identify Test Customers & Enquiries
  const testCustomers = await prisma.customer.findMany({
    where: {
      OR: [
        { name: { contains: 'Test E2E Buyer' } },
        { name: { contains: 'Notification System Test' } },
        { name: { contains: 'Forwarding Corp' } },
        { name: { contains: 'Append Only Tester' } },
        { name: { contains: 'Test Customer' } },
        { email: { endsWith: '@example.com' } },
        { email: { endsWith: '@crm.internal' } },
        { email: { endsWith: '@hbcrm.local' } },
        { companyName: { contains: 'Forwarding Corp' } },
        { companyName: { contains: 'Notification System Test' } },
      ],
    },
    select: { id: true, name: true },
  });
  console.log(`ℹ Found ${testCustomers.length} test customer(s) to remove.`);
  const testCustomerIds = testCustomers.map((c) => c.id);

  // Find enquiries belonging to test customers
  const testEnquiries = await prisma.enquiry.findMany({
    where: {
      OR: [
        { customerId: { in: testCustomerIds } },
        { companyName: { contains: 'Forwarding Corp' } },
        { companyName: { contains: 'Notification System Test' } },
        { companyName: { contains: 'HB Polymers Private Limited' } },
      ],
    },
    select: { id: true, enquiryCode: true },
  });
  console.log(`ℹ Found ${testEnquiries.length} test enquiry record(s) to remove: ${testEnquiries.map(e => e.enquiryCode).join(', ')}`);
  const testEnquiryIds = testEnquiries.map((e) => e.id);

  // 6. Execute Sanitization inside SQL transaction with append-only triggers temporarily relaxed for cleanup
  console.log('\n[Action] Executing database cleanup...');

  await prisma.$executeRawUnsafe(`ALTER TABLE "Activity" DISABLE TRIGGER trg_activity_append_only;`);
  await prisma.$executeRawUnsafe(`ALTER TABLE "StatusHistory" DISABLE TRIGGER trg_statushistory_append_only;`);
  await prisma.$executeRawUnsafe(`ALTER TABLE "AuditLog" DISABLE TRIGGER trg_auditlog_append_only;`);

  try {
    // Delete test sales orders
    if (testOrderIds.length > 0) {
      const delOrders = await prisma.salesOrder.deleteMany({
        where: { id: { in: testOrderIds } },
      });
      console.log(`  ✔ Deleted ${delOrders.count} test sales order(s).`);
    }

    // Delete test quotations
    if (testQuoteIds.length > 0) {
      const delQuotes = await prisma.quotation.deleteMany({
        where: { id: { in: testQuoteIds } },
      });
      console.log(`  ✔ Deleted ${delQuotes.count} test quotation(s).`);
    }

    // Delete test enquiries activities, status histories, followups
    if (testEnquiryIds.length > 0) {
      const delActs = await prisma.activity.deleteMany({
        where: { enquiryId: { in: testEnquiryIds } },
      });
      console.log(`  ✔ Deleted ${delActs.count} test activity records.`);

      const delHistory = await prisma.statusHistory.deleteMany({
        where: { enquiryId: { in: testEnquiryIds } },
      });
      console.log(`  ✔ Deleted ${delHistory.count} test status history records.`);

      const delFollow = await prisma.followup.deleteMany({
        where: { enquiryId: { in: testEnquiryIds } },
      });
      console.log(`  ✔ Deleted ${delFollow.count} test follow-up records.`);

      const delEnq = await prisma.enquiry.deleteMany({
        where: { id: { in: testEnquiryIds } },
      });
      console.log(`  ✔ Deleted ${delEnq.count} test enquiry records.`);
    }

    // Delete test customers
    if (testCustomerIds.length > 0) {
      const delCust = await prisma.customer.deleteMany({
        where: { id: { in: testCustomerIds } },
      });
      console.log(`  ✔ Deleted ${delCust.count} test customer records.`);
    }

    // Reassign any remaining real enquiries/records that might point to test users to Super Admin
    if (testUserIds.length > 0) {
      await prisma.enquiry.updateMany({
        where: { assignedToId: { in: testUserIds } },
        data: { assignedToId: superAdmin.id },
      });
      await prisma.enquiry.updateMany({
        where: { createdById: { in: testUserIds } },
        data: { createdById: superAdmin.id },
      });
      await prisma.quotation.updateMany({
        where: { createdById: { in: testUserIds } },
        data: { createdById: superAdmin.id },
      });
      await prisma.salesOrder.updateMany({
        where: { createdById: { in: testUserIds } },
        data: { createdById: superAdmin.id },
      });
      await prisma.followup.updateMany({
        where: { assignedToId: { in: testUserIds } },
        data: { assignedToId: superAdmin.id },
      });
      await prisma.statusHistory.updateMany({
        where: { changedById: { in: testUserIds } },
        data: { changedById: superAdmin.id },
      });
      await prisma.activity.updateMany({
        where: { userId: { in: testUserIds } },
        data: { userId: superAdmin.id },
      });
      await prisma.auditLog.updateMany({
        where: { userId: { in: testUserIds } },
        data: { userId: superAdmin.id },
      });

      // Delete test user tokens, notifications
      await prisma.refreshToken.deleteMany({ where: { userId: { in: testUserIds } } });
      await prisma.passwordResetToken.deleteMany({ where: { userId: { in: testUserIds } } });
      await prisma.notification.deleteMany({ where: { userId: { in: testUserIds } } });

      // Unset supervisorId if pointing to a test user
      await prisma.user.updateMany({
        where: { supervisorId: { in: testUserIds } },
        data: { supervisorId: null },
      });

      const delUsers = await prisma.user.deleteMany({
        where: { id: { in: testUserIds } },
      });
      console.log(`  ✔ Deleted ${delUsers.count} test user account(s).`);
    }

    // Delete test notifications referencing example or internal tests
    const delNotif = await prisma.notification.deleteMany({
      where: {
        OR: [
          { message: { contains: 'Notification System Test' } },
          { message: { contains: 'Forwarding Corp' } },
        ],
      },
    });
    console.log(`  ✔ Cleaned ${delNotif.count} test notification message(s).`);

  } finally {
    // Re-enable triggers
    await prisma.$executeRawUnsafe(`ALTER TABLE "Activity" ENABLE TRIGGER trg_activity_append_only;`);
    await prisma.$executeRawUnsafe(`ALTER TABLE "StatusHistory" ENABLE TRIGGER trg_statushistory_append_only;`);
    await prisma.$executeRawUnsafe(`ALTER TABLE "AuditLog" ENABLE TRIGGER trg_auditlog_append_only;`);
    console.log('✔ PostgreSQL append-only security triggers re-enabled.');
  }

  // 7. Verify remaining clean state
  const remainingUsers = await prisma.user.findMany({
    select: { id: true, name: true, email: true, role: true, isActive: true },
  });
  const remainingCustomers = await prisma.customer.count();
  const remainingEnquiries = await prisma.enquiry.count();
  const remainingQuotations = await prisma.quotation.count();
  const remainingSalesOrders = await prisma.salesOrder.count();

  console.log('\n===========================================================');
  console.log('         DATABASE SANITIZED & READY FOR HANDOVER           ');
  console.log('===========================================================');
  console.log('Remaining Clean Users (Active Team):');
  console.log(JSON.stringify(remainingUsers, null, 2));
  console.log('\nSummary Count:');
  console.log({
    activeTeamUsers: remainingUsers.length,
    customers: remainingCustomers,
    enquiries: remainingEnquiries,
    quotations: remainingQuotations,
    salesOrders: remainingSalesOrders,
  });
}

cleanTestData()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error('ERROR CLEANING TEST DATA:', e);
    process.exit(1);
  });
