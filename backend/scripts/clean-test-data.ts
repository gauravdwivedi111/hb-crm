import '../src/config/env.js';
import { prisma } from '../src/prisma/client.js';

const REAL_USER_EMAILS = [
  'gauravdubey964@gmail.com',
  'gauravdwivedi875@gmail.com',
  'raj@gmail.com',
  'sonu@gmail.com',
  'ajay@gmail.com',
];

async function cleanAllTestData() {
  console.log('===========================================================');
  console.log('      HB CRM — COMPLETE PRODUCTION HANDOVER CLEANUP        ');
  console.log('===========================================================');

  // 1. Verify Active Team Members
  const teamUsers = await prisma.user.findMany({
    where: { email: { in: REAL_USER_EMAILS } },
    select: { id: true, name: true, email: true, role: true, isActive: true },
    orderBy: { email: 'asc' },
  });
  console.log(`✔ Found ${teamUsers.length} authorized core team member(s):`);
  teamUsers.forEach((u) => console.log(`   - [${u.role}] ${u.name} <${u.email}>`));

  if (teamUsers.length === 0) {
    throw new Error('Fatal: No real team users found in the database. Aborting cleanup.');
  }

  // 2. Identify any stray test users
  const nonTeamUsers = await prisma.user.findMany({
    where: { email: { notIn: REAL_USER_EMAILS } },
    select: { id: true, email: true },
  });
  const nonTeamUserIds = nonTeamUsers.map((u) => u.id);
  if (nonTeamUserIds.length > 0) {
    console.log(`ℹ Found ${nonTeamUserIds.length} stray test user(s) to remove.`);
  }

  // 3. Temporarily disable PostgreSQL append-only security triggers
  console.log('\n[Action] Disabling append-only security triggers for sanitization...');
  await prisma.$executeRawUnsafe(`ALTER TABLE "Activity" DISABLE TRIGGER trg_activity_append_only;`);
  await prisma.$executeRawUnsafe(`ALTER TABLE "StatusHistory" DISABLE TRIGGER trg_statushistory_append_only;`);
  await prisma.$executeRawUnsafe(`ALTER TABLE "AuditLog" DISABLE TRIGGER trg_auditlog_append_only;`);
  console.log('✔ Triggers temporarily disabled.');

  try {
    // 4. Delete transactional test records in foreign-key safe order
    console.log('\n[Action] Purging all test transactional data...');

    // Sales Orders
    const delOrders = await prisma.salesOrder.deleteMany({});
    console.log(`  ✔ Deleted ${delOrders.count} sales order(s).`);

    // Quotations
    const delQuotes = await prisma.quotation.deleteMany({});
    console.log(`  ✔ Deleted ${delQuotes.count} quotation(s).`);

    // Activities
    const delActs = await prisma.activity.deleteMany({});
    console.log(`  ✔ Deleted ${delActs.count} activity record(s).`);

    // Status Histories
    const delHistory = await prisma.statusHistory.deleteMany({});
    console.log(`  ✔ Deleted ${delHistory.count} status history record(s).`);

    // Follow-ups
    const delFollow = await prisma.followup.deleteMany({});
    console.log(`  ✔ Deleted ${delFollow.count} follow-up record(s).`);

    // Attachments
    const delAttach = await prisma.attachment.deleteMany({});
    console.log(`  ✔ Deleted ${delAttach.count} attachment record(s).`);

    // Enquiries
    const delEnq = await prisma.enquiry.deleteMany({});
    console.log(`  ✔ Deleted ${delEnq.count} enquiry record(s).`);

    // Customers
    const delCust = await prisma.customer.deleteMany({});
    console.log(`  ✔ Deleted ${delCust.count} customer record(s).`);

    // Notifications
    const delNotif = await prisma.notification.deleteMany({});
    console.log(`  ✔ Deleted ${delNotif.count} notification(s).`);

    // Audit Logs
    const delAudit = await prisma.auditLog.deleteMany({});
    console.log(`  ✔ Deleted ${delAudit.count} audit log entry(ies).`);

    // Authentication & Reset Tokens
    const delRefresh = await prisma.refreshToken.deleteMany({});
    console.log(`  ✔ Deleted ${delRefresh.count} expired/test refresh token(s).`);

    const delReset = await prisma.passwordResetToken.deleteMany({});
    console.log(`  ✔ Deleted ${delReset.count} password reset token(s).`);

    // 5. Remove any stray test users
    if (nonTeamUserIds.length > 0) {
      const delUsers = await prisma.user.deleteMany({
        where: { id: { in: nonTeamUserIds } },
      });
      console.log(`  ✔ Deleted ${delUsers.count} test user account(s).`);
    }

    // 6. Reset login attempt counters on authorized team users
    await prisma.user.updateMany({
      where: { email: { in: REAL_USER_EMAILS } },
      data: {
        failedLoginCount: 0,
        lockedUntil: null,
        isActive: true,
      },
    });
    console.log('  ✔ Reset lockout flags and failed login counters on authorized team accounts.');

    // 7. Ensure default system settings exist
    await prisma.systemSettings.upsert({
      where: { id: 'default' },
      update: {},
      create: { id: 'default', allowEmployeeReassignment: false },
    });
    console.log('  ✔ SystemSettings verified (allowEmployeeReassignment: false).');

  } finally {
    // 8. Re-enable PostgreSQL append-only security triggers
    await prisma.$executeRawUnsafe(`ALTER TABLE "Activity" ENABLE TRIGGER trg_activity_append_only;`);
    await prisma.$executeRawUnsafe(`ALTER TABLE "StatusHistory" ENABLE TRIGGER trg_statushistory_append_only;`);
    await prisma.$executeRawUnsafe(`ALTER TABLE "AuditLog" ENABLE TRIGGER trg_auditlog_append_only;`);
    console.log('\n✔ PostgreSQL append-only security triggers successfully re-enabled.');
  }

  // 9. Run Final Verification
  const finalCounts = {
    users: await prisma.user.count(),
    products: await prisma.product.count(),
    customers: await prisma.customer.count(),
    enquiries: await prisma.enquiry.count(),
    quotations: await prisma.quotation.count(),
    salesOrders: await prisma.salesOrder.count(),
    followups: await prisma.followup.count(),
    activities: await prisma.activity.count(),
    statusHistories: await prisma.statusHistory.count(),
    attachments: await prisma.attachment.count(),
    notifications: await prisma.notification.count(),
    auditLogs: await prisma.auditLog.count(),
    refreshTokens: await prisma.refreshToken.count(),
    passwordResetTokens: await prisma.passwordResetToken.count(),
  };

  const finalUsers = await prisma.user.findMany({
    select: { id: true, name: true, email: true, role: true, isActive: true },
    orderBy: { role: 'asc' },
  });

  console.log('\n===========================================================');
  console.log('          HANDOVER VERIFICATION REPORT                     ');
  console.log('===========================================================');
  console.log('Database Table Counts:');
  console.log(JSON.stringify(finalCounts, null, 2));
  console.log('\nActive Team Users:');
  console.log(JSON.stringify(finalUsers, null, 2));
  console.log('\n✨ Database is 100% clean, pristine, and ready for production handover!');
}

cleanAllTestData()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error('ERROR DURING CLEANUP:', e);
    process.exit(1);
  });
