export type DocumentType = 'QUOTATION' | 'PROFORMA_INVOICE' | 'TAX_INVOICE';

export interface TaxCalculationLineItem {
  description: string;
  hsnCode?: string | null;
  quantity: number | string;
  unitPrice: number | string;
  taxRate: number | string;
  unit?: string | null;
}

export interface TaxItemBreakdown {
  description: string;
  hsnCode: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  taxableValue: number;
  taxRate: number;
  cgstRate: number;
  cgstAmount: number;
  sgstRate: number;
  sgstAmount: number;
  utgstRate: number;
  utgstAmount: number;
  igstRate: number;
  igstAmount: number;
  totalTax: number;
  lineTotal: number;
}

export interface TaxSlabSummary {
  taxRate: number;
  taxableValue: number;
  cgstAmount: number;
  sgstAmount: number;
  utgstAmount: number;
  igstAmount: number;
  totalTax: number;
}

export interface TaxCalculationResult {
  isInterState: boolean;
  isUnionTerritory: boolean;
  placeOfSupply: string;
  placeOfSupplyStateCode: string;
  items: TaxItemBreakdown[];
  subtotal: number;
  taxableValue: number;
  cgstTotal: number;
  sgstTotal: number;
  utgstTotal: number;
  igstTotal: number;
  totalTax: number;
  discountAmount: number;
  freightAmount: number;
  otherCharges: number;
  roundOff: number;
  grandTotal: number;
  taxSlabs: TaxSlabSummary[];
  amountInWords: string;
  taxInWords: string;
  validationWarnings: string[];
  validationErrors: string[];
}

export const SUPPLIER_STATE_CODE = '27';
export const SUPPLIER_STATE_NAME = 'Maharashtra';
export const SUPPLIER_GSTIN = '27BAUPD5356D1ZK';
export const SUPPLIER_PAN = 'BAUPD5356D';
export const SUPPLIER_NAME = 'HB POLYTECH INDUSTRIES';
export const SUPPLIER_ADDRESS_LINE1 = 'WALHEKARWADI CHOWK NEAR PCMC SCHOOL, SR. NO. 113/10K SARASWTI NIWAS, WALHEKARWADI, CHINCHWAD -';
export const SUPPLIER_ADDRESS_LINE2 = 'RAVET, CHINCHWAD, Pune, Maharashtra - 411033, India';
export const SUPPLIER_PHONE = '8956117811';
export const SUPPLIER_EMAIL = 'hbpolytechind@gmail.com';
export const BANK_NAME = 'AXIS BANK';
export const BANK_ACCOUNT_NO = '921030005804008';
export const BANK_IFSC = 'UTIB0003144';
export const BANK_BRANCH = 'RAVET';
export const UTGST_STATE_CODES = new Set(['04', '26', '31', '35', '38', '97']);

export function roundToTwoDecimals(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function numberToWordsINR(amount: number): string {
  if (isNaN(amount) || amount === 0) {
    return 'Rupees Zero Only.';
  }

  const isNegative = amount < 0;
  const absAmount = Math.abs(amount);

  const rupees = Math.floor(absAmount);
  const paise = Math.round((absAmount - rupees + Number.EPSILON) * 100);

  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen'
  ];
  const tens = [
    '', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'
  ];

  function convertBelowThousand(n: number): string {
    let str = '';
    if (n >= 100) {
      str += ones[Math.floor(n / 100)] + ' Hundred ';
      n %= 100;
    }
    if (n >= 20) {
      str += tens[Math.floor(n / 10)] + ' ';
      n %= 10;
    }
    if (n > 0) {
      str += ones[n] + ' ';
    }
    return str.trim();
  }

  function convertInteger(num: number): string {
    if (num === 0) return 'Zero';
    let words = '';
    const crore = Math.floor(num / 10000000);
    let remainder = num % 10000000;
    const lakh = Math.floor(remainder / 100000);
    remainder = remainder % 100000;
    const thousand = Math.floor(remainder / 1000);
    remainder = remainder % 1000;

    if (crore > 0) {
      words += convertBelowThousand(crore) + ' Crore ';
    }
    if (lakh > 0) {
      words += convertBelowThousand(lakh) + ' Lakh ';
    }
    if (thousand > 0) {
      words += convertBelowThousand(thousand) + ' Thousand ';
    }
    if (remainder > 0) {
      words += convertBelowThousand(remainder);
    }
    return words.trim();
  }

  const rupeeWords = rupees > 0 ? convertInteger(rupees) : 'Zero';
  let result = `Rupees ${rupeeWords}`;

  if (paise > 0) {
    const paiseWords = convertBelowThousand(paise);
    result += ` and ${paiseWords} Paise`;
  }

  result += ' Only.';

  return isNegative ? `Minus ${result}` : result;
}

export function determineGstTreatment(placeOfSupplyStateCode: string, supplierStateCode: string = SUPPLIER_STATE_CODE): {
  isInterState: boolean;
  isUnionTerritory: boolean;
} {
  const cleanPos = (placeOfSupplyStateCode || '').trim();
  const cleanSup = (supplierStateCode || '').trim();

  const isInterState = cleanPos !== cleanSup;
  const isUnionTerritory = !isInterState && UTGST_STATE_CODES.has(cleanPos);

  return { isInterState, isUnionTerritory };
}

export interface CalculateTaxesOptions {
  items: TaxCalculationLineItem[];
  placeOfSupplyStateCode?: string;
  placeOfSupplyName?: string;
  customerGstin?: string | null;
  applyRoundOff?: boolean;
  manualRoundOff?: number;
  discountAmount?: number;
  freightAmount?: number;
  otherCharges?: number;
}

export function calculateDocumentFinancials(options: CalculateTaxesOptions): TaxCalculationResult {
  const {
    items = [],
    placeOfSupplyStateCode = SUPPLIER_STATE_CODE,
    placeOfSupplyName = SUPPLIER_STATE_NAME,
    customerGstin,
    applyRoundOff = false,
    manualRoundOff,
    discountAmount = 0,
    freightAmount = 0,
    otherCharges = 0,
  } = options;

  const validationErrors: string[] = [];
  const validationWarnings: string[] = [];

  let effectiveStateCode = placeOfSupplyStateCode;
  if (!effectiveStateCode && customerGstin && customerGstin.length >= 2) {
    effectiveStateCode = customerGstin.substring(0, 2);
  }
  if (!effectiveStateCode) {
    effectiveStateCode = SUPPLIER_STATE_CODE;
  }

  const { isInterState, isUnionTerritory } = determineGstTreatment(effectiveStateCode, SUPPLIER_STATE_CODE);

  const processedItems: TaxItemBreakdown[] = [];
  const slabMap = new Map<number, TaxSlabSummary>();

  let subtotal = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let utgstTotal = 0;
  let igstTotal = 0;

  for (let idx = 0; idx < items.length; idx++) {
    const it = items[idx];
    if (!it) continue;
    const qty = Number(it.quantity) || 0;
    const rate = Number(it.unitPrice) || 0;
    const taxRate = Number(it.taxRate) || 0;
    const hsn = (it.hsnCode || '').trim();
    const unit = (it.unit || 'Pcs').trim();

    if (qty <= 0) {
      validationErrors.push(`Item ${idx + 1} (${it.description || 'Unnamed'}): Quantity must be greater than zero.`);
    }
    if (rate < 0) {
      validationErrors.push(`Item ${idx + 1} (${it.description || 'Unnamed'}): Rate cannot be negative.`);
    }

    if (hsn === '39172110') {
      validationWarnings.push(
        `Item ${idx + 1} (${it.description}): HSN 39172110 corresponds to plastic pipes/tubes. Verify classification if this item is a waterproofing chemical or polymer bonding agent.`
      );
    } else if (!hsn) {
      validationWarnings.push(`Item ${idx + 1} (${it.description || 'Product'}): Missing HSN/SAC code.`);
    }

    const taxableValue = roundToTwoDecimals(qty * rate);
    subtotal = roundToTwoDecimals(subtotal + taxableValue);

    let cgstRate = 0;
    let cgstAmount = 0;
    let sgstRate = 0;
    let sgstAmount = 0;
    let utgstRate = 0;
    let utgstAmount = 0;
    let igstRate = 0;
    let igstAmount = 0;

    if (taxRate > 0) {
      if (isInterState) {
        igstRate = taxRate;
        igstAmount = roundToTwoDecimals(taxableValue * (igstRate / 100));
        igstTotal = roundToTwoDecimals(igstTotal + igstAmount);
      } else if (isUnionTerritory) {
        cgstRate = roundToTwoDecimals(taxRate / 2);
        utgstRate = roundToTwoDecimals(taxRate / 2);
        cgstAmount = roundToTwoDecimals(taxableValue * (cgstRate / 100));
        utgstAmount = roundToTwoDecimals(taxableValue * (utgstRate / 100));
        cgstTotal = roundToTwoDecimals(cgstTotal + cgstAmount);
        utgstTotal = roundToTwoDecimals(utgstTotal + utgstAmount);
      } else {
        cgstRate = roundToTwoDecimals(taxRate / 2);
        sgstRate = roundToTwoDecimals(taxRate / 2);
        cgstAmount = roundToTwoDecimals(taxableValue * (cgstRate / 100));
        sgstAmount = roundToTwoDecimals(taxableValue * (sgstRate / 100));
        cgstTotal = roundToTwoDecimals(cgstTotal + cgstAmount);
        sgstTotal = roundToTwoDecimals(sgstTotal + sgstAmount);
      }
    }

    const itemTotalTax = roundToTwoDecimals(cgstAmount + sgstAmount + utgstAmount + igstAmount);
    const lineTotal = roundToTwoDecimals(taxableValue + itemTotalTax);

    processedItems.push({
      description: it.description || 'Product Description',
      hsnCode: hsn,
      quantity: qty,
      unit,
      unitPrice: rate,
      taxableValue,
      taxRate,
      cgstRate,
      cgstAmount,
      sgstRate,
      sgstAmount,
      utgstRate,
      utgstAmount,
      igstRate,
      igstAmount,
      totalTax: itemTotalTax,
      lineTotal,
    });

    const existingSlab = slabMap.get(taxRate) || {
      taxRate,
      taxableValue: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      utgstAmount: 0,
      igstAmount: 0,
      totalTax: 0,
    };
    existingSlab.taxableValue = roundToTwoDecimals(existingSlab.taxableValue + taxableValue);
    existingSlab.cgstAmount = roundToTwoDecimals(existingSlab.cgstAmount + cgstAmount);
    existingSlab.sgstAmount = roundToTwoDecimals(existingSlab.sgstAmount + sgstAmount);
    existingSlab.utgstAmount = roundToTwoDecimals(existingSlab.utgstAmount + utgstAmount);
    existingSlab.igstAmount = roundToTwoDecimals(existingSlab.igstAmount + igstAmount);
    existingSlab.totalTax = roundToTwoDecimals(existingSlab.totalTax + itemTotalTax);
    slabMap.set(taxRate, existingSlab);
  }

  const totalTax = roundToTwoDecimals(cgstTotal + sgstTotal + utgstTotal + igstTotal);
  const taxableValue = subtotal;

  const netBeforeRoundOff = roundToTwoDecimals(
    taxableValue + totalTax + freightAmount + otherCharges - discountAmount
  );

  let roundOff = 0;
  let grandTotal = netBeforeRoundOff;

  if (manualRoundOff != null && !isNaN(manualRoundOff)) {
    roundOff = roundToTwoDecimals(manualRoundOff);
    grandTotal = roundToTwoDecimals(netBeforeRoundOff + roundOff);
  } else if (applyRoundOff) {
    const roundedTarget = Math.round(netBeforeRoundOff);
    roundOff = roundToTwoDecimals(roundedTarget - netBeforeRoundOff);
    grandTotal = roundToTwoDecimals(roundedTarget);
  }

  const amountInWords = numberToWordsINR(grandTotal);
  const taxInWords = numberToWordsINR(totalTax);

  const componentSum = roundToTwoDecimals(cgstTotal + sgstTotal + utgstTotal + igstTotal);
  if (componentSum !== totalTax) {
    validationErrors.push(
      `Internal tax reconciliation error: Component sum (₹${componentSum}) does not equal total tax (₹${totalTax}).`
    );
  }

  const taxSlabs = Array.from(slabMap.values()).sort((a, b) => a.taxRate - b.taxRate);

  return {
    isInterState,
    isUnionTerritory,
    placeOfSupply: placeOfSupplyName,
    placeOfSupplyStateCode: effectiveStateCode,
    items: processedItems,
    subtotal,
    taxableValue,
    cgstTotal,
    sgstTotal,
    utgstTotal,
    igstTotal,
    totalTax,
    discountAmount: roundToTwoDecimals(discountAmount),
    freightAmount: roundToTwoDecimals(freightAmount),
    otherCharges: roundToTwoDecimals(otherCharges),
    roundOff,
    grandTotal,
    taxSlabs,
    amountInWords,
    taxInWords,
    validationWarnings,
    validationErrors,
  };
}
