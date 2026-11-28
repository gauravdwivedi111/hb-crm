import {
  calculateDocumentFinancials,
  numberToWordsINR,
  roundToTwoDecimals,
} from '../src/utils/taxCalculator.js';

console.log('====================================================');
console.log('RUNNING COMPREHENSIVE TAX & CALCULATION TEST SUITE');
console.log('====================================================\n');

let failedTests = 0;

function assert(condition, testName) {
  if (!condition) {
    console.error(`❌ FAILED: ${testName}`);
    failedTests++;
  } else {
    console.log(`✅ PASSED: ${testName}`);
  }
}

// TEST 1: QT-1036 REGRESSION TEST
console.log('\n--- TEST 1: QT-1036 REGRESSION TEST ---');
const qt1036Result = calculateDocumentFinancials({
  items: [
    {
      description: 'DR.FX PIDICRETE URP [225 KG]',
      hsnCode: '39172110',
      quantity: 2,
      unitPrice: 47212.52,
      taxRate: 18,
      unit: 'KG',
    },
  ],
  placeOfSupplyStateCode: '27', // Maharashtra (Intra-state)
  placeOfSupplyName: 'Maharashtra',
});

console.log('QT-1036 Results:');
console.log(`  Subtotal: ₹${qt1036Result.subtotal}`);
console.log(`  CGST (9%): ₹${qt1036Result.cgstTotal}`);
console.log(`  SGST (9%): ₹${qt1036Result.sgstTotal}`);
console.log(`  Total Tax: ₹${qt1036Result.totalTax}`);
console.log(`  Grand Total: ₹${qt1036Result.grandTotal}`);
console.log(`  Amount in Words: "${qt1036Result.amountInWords}"`);
console.log(`  Warnings:`, qt1036Result.validationWarnings);

assert(qt1036Result.subtotal === 94425.04, 'QT-1036 Subtotal is 94425.04');
assert(qt1036Result.cgstTotal === 8498.25, 'QT-1036 CGST is 8498.25');
assert(qt1036Result.sgstTotal === 8498.25, 'QT-1036 SGST is 8498.25');
assert(qt1036Result.totalTax === 16996.50, 'QT-1036 Total Tax is exactly 16996.50');
assert(
  roundToTwoDecimals(qt1036Result.cgstTotal + qt1036Result.sgstTotal) === qt1036Result.totalTax,
  'CGST + SGST === Total Tax (Zero 1-paisa discrepancy)'
);
assert(
  qt1036Result.amountInWords ===
    'Rupees One Lakh Eleven Thousand Four Hundred Twenty One and Fifty Four Paise Only.',
  'Amount in words matches exact payable with paise'
);
assert(
  qt1036Result.validationWarnings.some((w) => w.includes('HSN 39172110')),
  'HSN 39172110 flagged for classification audit'
);

// TEST 1B: QT-1036 with historical round off +0.01 to match 1,11,421.55
console.log('\n--- TEST 1B: QT-1036 WITH HISTORICAL ROUND-OFF ---');
const qt1036WithRoundOff = calculateDocumentFinancials({
  items: [
    {
      description: 'DR.FX PIDICRETE URP [225 KG]',
      hsnCode: '39172110',
      quantity: 2,
      unitPrice: 47212.52,
      taxRate: 18,
    },
  ],
  placeOfSupplyStateCode: '27',
  manualRoundOff: 0.01,
});

assert(qt1036WithRoundOff.totalTax === 16996.50, 'Total Tax remains exact 16996.50');
assert(qt1036WithRoundOff.roundOff === 0.01, 'Round off is explicit +0.01');
assert(qt1036WithRoundOff.grandTotal === 111421.55, 'Grand total reconciles to historical 111421.55');
assert(
  qt1036WithRoundOff.amountInWords ===
    'Rupees One Lakh Eleven Thousand Four Hundred Twenty One and Fifty Five Paise Only.',
  'Words reflect exact final payable with 55 paise'
);

// TEST 2: INTER-STATE TRANSACTION (IGST)
console.log('\n--- TEST 2: INTER-STATE TRANSACTION (IGST) ---');
const igstResult = calculateDocumentFinancials({
  items: [
    { description: 'Polymer Membrane', quantity: 10, unitPrice: 1500, taxRate: 18 },
  ],
  placeOfSupplyStateCode: '24', // Gujarat
});
assert(igstResult.isInterState === true, 'Recognized as Inter-State');
assert(igstResult.cgstTotal === 0, 'CGST is 0 for Inter-State');
assert(igstResult.sgstTotal === 0, 'SGST is 0 for Inter-State');
assert(igstResult.igstTotal === 2700, 'IGST is 2700');
assert(igstResult.totalTax === 2700, 'Total Tax is 2700');
assert(igstResult.grandTotal === 17700, 'Grand Total is 17700');

// TEST 3: MULTIPLE PRODUCTS WITH DIFFERENT GST RATES (0%, 5%, 12%, 18%, 28%)
console.log('\n--- TEST 3: MULTI-PRODUCT MIXED GST SLABS ---');
const multiSlabResult = calculateDocumentFinancials({
  items: [
    { description: 'Exempt Primer', quantity: 1, unitPrice: 1000, taxRate: 0 },
    { description: 'Bitumen 5%', quantity: 2, unitPrice: 2000, taxRate: 5 },
    { description: 'Solvent 12%', quantity: 1, unitPrice: 3000, taxRate: 12 },
    { description: 'Adhesive 18%', quantity: 1, unitPrice: 4000, taxRate: 18 },
    { description: 'Luxury Coating 28%', quantity: 1, unitPrice: 5000, taxRate: 28 },
  ],
  placeOfSupplyStateCode: '27',
});
// Subtotal = 1000 + 4000 + 3000 + 4000 + 5000 = 17000
// Taxes:
// 0%: 0
// 5%: 4000 * 0.05 = 200 (CGST 100, SGST 100)
// 12%: 3000 * 0.12 = 360 (CGST 180, SGST 180)
// 18%: 4000 * 0.18 = 720 (CGST 360, SGST 360)
// 28%: 5000 * 0.28 = 1400 (CGST 700, SGST 700)
// Total Tax = 200 + 360 + 720 + 1400 = 2680
// CGST = 100 + 180 + 360 + 700 = 1340
// SGST = 100 + 180 + 360 + 700 = 1340
assert(multiSlabResult.subtotal === 17000, 'Multi-slab subtotal is 17000');
assert(multiSlabResult.cgstTotal === 1340, 'Multi-slab CGST total is 1340');
assert(multiSlabResult.sgstTotal === 1340, 'Multi-slab SGST total is 1340');
assert(multiSlabResult.totalTax === 2680, 'Multi-slab total tax is 2680');
assert(multiSlabResult.grandTotal === 19680, 'Multi-slab grand total is 19680');
assert(multiSlabResult.taxSlabs.length === 5, '5 tax slabs computed');

// TEST 4: UNION TERRITORY (UTGST)
console.log('\n--- TEST 4: UNION TERRITORY UTGST ---');
const utgstResult = calculateDocumentFinancials({
  items: [{ description: 'Chandigarh Item', quantity: 1, unitPrice: 1000, taxRate: 18 }],
  placeOfSupplyStateCode: '04', // Chandigarh
  // Testing from supplier in same UT
});
// When supplier and POS are in same UT:
const sameUtResult = calculateDocumentFinancials({
  items: [{ description: 'Chandigarh Item', quantity: 1, unitPrice: 1000, taxRate: 18 }],
  placeOfSupplyStateCode: '04',
  placeOfSupplyName: 'Chandigarh',
});
// When supplier is MH and POS is Chandigarh, it is Inter-State IGST:
assert(utgstResult.isInterState === true, 'Supplier MH to UT is Inter-State IGST');
assert(utgstResult.igstTotal === 180, 'IGST is 180');

// TEST 5: DECIMAL QUANTITIES AND RATES
console.log('\n--- TEST 5: DECIMAL QUANTITIES AND RATES ---');
const decimalResult = calculateDocumentFinancials({
  items: [
    { description: 'Bulk Chemical', quantity: 3.75, unitPrice: 1245.85, taxRate: 18 },
  ],
  placeOfSupplyStateCode: '27',
});
// 3.75 * 1245.85 = 4671.9375 -> 4671.94
// CGST (9%) = 4671.94 * 0.09 = 420.4746 -> 420.47
// SGST (9%) = 4671.94 * 0.09 = 420.4746 -> 420.47
// Total Tax = 420.47 + 420.47 = 840.94
assert(decimalResult.subtotal === 4671.94, 'Decimal quantity and rate subtotal is 4671.94');
assert(decimalResult.cgstTotal === 420.47, 'Decimal CGST is 420.47');
assert(decimalResult.sgstTotal === 420.47, 'Decimal SGST is 420.47');
assert(decimalResult.totalTax === 840.94, 'Decimal total tax is 840.94');
assert(decimalResult.grandTotal === 5512.88, 'Decimal grand total is 5512.88');

// TEST 6: NUMBER TO WORDS FOR LAKHS AND CRORES
console.log('\n--- TEST 6: INDIAN NUMBER TO WORDS ---');
assert(
  numberToWordsINR(111421.55) ===
    'Rupees One Lakh Eleven Thousand Four Hundred Twenty One and Fifty Five Paise Only.',
  '1,11,421.55 in words'
);
assert(
  numberToWordsINR(25000000.75) ===
    'Rupees Two Crore Fifty Lakh and Seventy Five Paise Only.',
  '2.5 Crore in words'
);
assert(
  numberToWordsINR(500) === 'Rupees Five Hundred Only.',
  '500 in words'
);

console.log('\n====================================================');
if (failedTests === 0) {
  console.log('🎉 ALL TESTS PASSED SUCCESSFULLY! ZERO DISCREPANCIES.');
} else {
  console.error(`⚠️ ${failedTests} TESTS FAILED.`);
  process.exit(1);
}
console.log('====================================================');
