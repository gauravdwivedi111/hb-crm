import { prisma } from '../src/prisma/client.js';

async function main() {
  const q = await prisma.quotation.findFirst({
    where: { quotationNumber: 'QT-1036' },
    include: { enquiry: { include: { customer: true } } }
  });
  console.log('--- QT-1036 RECORD ---');
  console.log(JSON.stringify(q, null, 2));
}

main().catch(console.error).finally(() => prisma.$disconnect());
