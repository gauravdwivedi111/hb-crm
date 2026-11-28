import { forwardRef } from 'react';
import { QuotationLineItem } from '../types/api.types';
import {
  calculateDocumentFinancials,
  SUPPLIER_GSTIN,
  SUPPLIER_PAN,
  SUPPLIER_STATE_CODE,
  SUPPLIER_NAME,
  SUPPLIER_ADDRESS_LINE1,
  SUPPLIER_ADDRESS_LINE2,
  SUPPLIER_PHONE,
  SUPPLIER_EMAIL,
  BANK_NAME,
  BANK_ACCOUNT_NO,
  BANK_IFSC,
  BANK_BRANCH,
} from '../utils/taxCalculator';

export type DocumentType = 'QUOTATION' | 'PROFORMA_INVOICE' | 'TAX_INVOICE';

export interface QuotationDocumentSheetProps {
  documentType?: DocumentType;
  copyLabel?: string;
  invoiceNo: string;
  invoiceDate: string;
  validUntilDate?: string;
  refNo?: string;
  refDate?: string;
  supplierCode?: string;
  modeOfPayment?: string;
  dispatchThrough?: string;
  destination?: string;
  distance?: string;
  placeOfSupply?: string;
  placeOfSupplyStateCode?: string;
  billType?: string;
  ewayBill?: string;
  orderNo?: string;
  deliveryChallanNo?: string;
  customerName: string;
  billingAddress?: string;
  billingCityState?: string;
  customerGstin?: string;
  customerPhone?: string;
  customerEmail?: string;
  customerStateCode?: string;
  shippingName?: string;
  shippingAddress?: string;
  shippingCityState?: string;
  salesman?: string;
  items: QuotationLineItem[];
  applyRoundOff?: boolean;
  narration?: string;
  customTerms?: string[];
  hideQrCode?: boolean;
}

export const QuotationDocumentSheet = forwardRef<HTMLDivElement, QuotationDocumentSheetProps>(
  (
    {
      documentType = 'QUOTATION',
      copyLabel,
      invoiceNo,
      invoiceDate,
      validUntilDate,
      refNo = '',
      refDate = '',
      supplierCode = '',
      modeOfPayment = '100% ADVANCE',
      dispatchThrough = '',
      destination = '',
      distance = '',
      placeOfSupply = 'Maharashtra',
      placeOfSupplyStateCode = '27',
      billType = 'Credit',
      ewayBill = '| Dated //',
      orderNo = '',
      deliveryChallanNo = '',
      customerName,
      billingAddress = '',
      billingCityState = '',
      customerGstin = '',
      customerPhone = '',
      customerEmail = '',
      customerStateCode = '27',
      shippingName = '',
      shippingAddress = '',
      shippingCityState = '',
      salesman = 'RAJSHREE',
      items = [],
      applyRoundOff = true,
      narration = '',
      customTerms,
      hideQrCode = false,
    },
    ref
  ) => {
    // Run verified financial calculation
    const calculation = calculateDocumentFinancials({
      items: items.map((it) => ({
        description: it.description,
        hsnCode: it.hsnCode || it.hsn,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        taxRate: it.taxRate,
        unit: it.unit,
      })),
      placeOfSupplyStateCode: placeOfSupplyStateCode || customerStateCode || '27',
      placeOfSupplyName: placeOfSupply,
      customerGstin: customerGstin || undefined,
      applyRoundOff,
    });

    const isInterState = calculation.isInterState;
    const isUnionTerritory = calculation.isUnionTerritory;

    // Headings & Copy labels based on Document Type
    let titleHeading = 'COMMERCIAL QUOTATION';
    let defaultCopy = 'CUSTOMER COPY';
    let docNumberLabel = 'Quotation No.';
    let docDateLabel = 'Quotation Date';
    let declarationText =
      'This quotation is a preliminary commercial estimate and does not constitute a Tax Invoice. Rates and availability are valid until the specified date.';

    if (documentType === 'PROFORMA_INVOICE') {
      titleHeading = 'PROFORMA INVOICE';
      defaultCopy = 'CUSTOMER COPY (PRELIMINARY)';
      docNumberLabel = 'Proforma Invoice No.';
      docDateLabel = 'Date of Issue';
      declarationText =
        'This is a Proforma Invoice issued for advance payment purposes. It is not a Tax Invoice. Standard Tax Invoice will be issued upon dispatch of goods.';
    } else if (documentType === 'TAX_INVOICE') {
      titleHeading = 'TAX INVOICE';
      defaultCopy = 'ORIGINAL FOR RECIPIENT';
      docNumberLabel = 'Invoice No.';
      docDateLabel = 'Invoice Date';
      declarationText =
        'We declare that this invoice shows the actual price of the goods / services described and that all particulars are true and correct.';
    }

    const resolvedCopyLabel = copyLabel !== undefined ? copyLabel : defaultCopy;

    const defaultTerms = [
      '1) 100% ADVANCE PAYMENTS.',
      '2) TRANSPORT EXTRA.',
      '3) RATE VALID ONLY FOR 10 DAYS.',
    ];
    const termsToRender = customTerms && customTerms.length > 0 ? customTerms : defaultTerms;

    const totalQty = calculation.items.reduce((sum, it) => sum + (Number(it.quantity) || 0), 0);

    return (
      <div
        ref={ref}
        id="quotation-printable-sheet"
        className="bg-white text-black shadow-lg mx-auto w-full max-w-[790px] p-4 sm:p-6 border border-black print:border-none print:shadow-none print:p-0 print:m-0"
        style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
      >
        {/* TOP HEADER BAR */}
        <div className="flex items-center justify-between pb-1 text-[11px] font-sans">
          <div className="font-bold text-[12px]">
            GSTIN : <span className="font-extrabold">{SUPPLIER_GSTIN}</span>
          </div>
          <div className="text-center font-bold text-[15px] underline tracking-wide uppercase text-black">
            {titleHeading}
          </div>
          <div className="text-right text-[11px] font-bold text-slate-800">
            {resolvedCopyLabel}
          </div>
        </div>

        {/* MAIN OUTER BORDER BOX */}
        <div className="border border-black text-[11px] leading-[1.35]">
          {/* 1. COMPANY HEADER BOX */}
          <div className="flex items-center justify-between p-2.5 border-b border-black gap-2">
            {/* Left: Official Company Logo */}
            <div className="w-[125px] shrink-0 flex items-center justify-center">
              <img
                src="/hb-polytech-logo.png"
                alt="HB Polytech Industries Logo"
                className="max-h-[82px] w-auto object-contain"
                onError={(e) => {
                  (e.currentTarget as HTMLElement).style.display = 'none';
                }}
              />
            </div>

            {/* Center: Company Details */}
            <div className="flex-1 text-center px-1">
              <div className="text-[17px] font-black tracking-wide text-black uppercase leading-tight mb-0.5">
                {SUPPLIER_NAME}
              </div>
              <div className="text-[9.5px] leading-snug font-medium text-black">
                {SUPPLIER_ADDRESS_LINE1}
              </div>
              <div className="text-[9.5px] leading-snug font-medium text-black">
                {SUPPLIER_ADDRESS_LINE2}
              </div>
              <div className="text-[10px] font-bold text-black mt-0.5">
                Phone No: {SUPPLIER_PHONE} &nbsp;|&nbsp; Email: {SUPPLIER_EMAIL}
              </div>
              <div className="text-[9.5px] font-semibold text-black">
                PAN No: {SUPPLIER_PAN} &nbsp;|&nbsp; State Code : {SUPPLIER_STATE_CODE}
              </div>
            </div>

            {/* Right: Payment QR Code */}
            {!hideQrCode ? (
              <div className="w-[125px] shrink-0 text-center flex flex-col items-center justify-center">
                <div className="text-[8.5px] font-bold uppercase tracking-tight text-black mb-1">
                  Scan QR for Payment
                </div>
                <img
                  src="/payment-qr.png"
                  alt="UPI Payment QR Code"
                  className="w-[72px] h-[72px] object-contain border border-slate-300"
                />
              </div>
            ) : (
              <div className="w-[125px] shrink-0"></div>
            )}
          </div>

          {/* 2. DOCUMENT METADATA GRID (2 Equal Columns) */}
          <div className="grid grid-cols-2 border-b border-black text-[10.5px]">
            {/* Left Column */}
            <div className="p-2 border-r border-black space-y-0.5">
              <div className="flex">
                <span className="w-36 font-semibold">{docNumberLabel}</span>
                <span className="font-bold">: {invoiceNo}</span>
              </div>
              <div className="flex">
                <span className="w-36 font-semibold">Ref No / PO No</span>
                <span className="font-bold">: {refNo || 'N/A'}</span>
              </div>
              <div className="flex">
                <span className="w-36 font-semibold">Supplier Code</span>
                <span>: {supplierCode || 'N/A'}</span>
              </div>
              <div className="flex">
                <span className="w-36 font-semibold">Mode/Terms of Paym</span>
                <span className="font-semibold">: {modeOfPayment}</span>
              </div>
              <div className="flex">
                <span className="w-36 font-semibold">Eway Bill No & Date</span>
                <span>: {ewayBill}</span>
              </div>
              <div className="flex">
                <span className="w-36 font-semibold">Place of Supply</span>
                <span className="font-semibold">
                  : {placeOfSupply} ({placeOfSupplyStateCode})
                </span>
              </div>
            </div>

            {/* Right Column */}
            <div className="p-2 space-y-0.5">
              <div className="flex">
                <span className="w-32 font-semibold">{docDateLabel}</span>
                <span className="font-bold">: {invoiceDate}</span>
              </div>
              {validUntilDate && (
                <div className="flex text-amber-900 font-semibold">
                  <span className="w-32 font-semibold">Valid Until</span>
                  <span>: {validUntilDate}</span>
                </div>
              )}
              <div className="flex">
                <span className="w-32 font-semibold">Ref / PO Date</span>
                <span>: {refDate || invoiceDate}</span>
              </div>
              <div className="flex">
                <span className="w-32 font-semibold">Dispatch Through</span>
                <span>: {dispatchThrough || 'Road Transport'}</span>
              </div>
              <div className="flex">
                <span className="w-32 font-semibold">Destination</span>
                <span className="font-bold">: {destination || 'Pune'}</span>
              </div>
              <div className="flex">
                <span className="w-32 font-semibold">Distance</span>
                <span>: {distance || 'Local'}</span>
              </div>
              <div className="flex">
                <span className="w-32 font-semibold">Bill Type</span>
                <span>: {billType}</span>
              </div>
            </div>
          </div>

          {/* 3. BILLING & SHIPPING ADDRESSES (2 Columns) */}
          <div className="grid grid-cols-2 border-b border-black text-[10.5px]">
            {/* Left: Customer Name & Billing Address */}
            <div className="p-2 border-r border-black flex flex-col justify-between">
              <div>
                <div className="font-bold text-[11px] mb-1 underline">
                  Customer Name & Billing Address
                </div>
                <div className="font-bold text-[11px] text-black uppercase">
                  {customerName || 'Party Name'}
                </div>
                <div className="text-[10px] leading-tight text-slate-900 whitespace-pre-line mt-0.5">
                  {billingAddress}
                </div>
                {billingCityState && (
                  <div className="text-[10px] leading-tight text-slate-900 mt-0.5">
                    {billingCityState}
                  </div>
                )}
              </div>
              <div className="mt-2 pt-1 border-t border-slate-300 space-y-0.5 text-[10px]">
                <div>
                  <span className="font-semibold">GSTIN / UIN : </span>
                  <span className="font-bold font-mono">{customerGstin || 'URP (Unregistered)'}</span>
                </div>
                <div>
                  <span className="font-semibold">Phone : </span>
                  <span>{customerPhone || 'N/A'}</span>
                </div>
                <div>
                  <span className="font-semibold">Email : </span>
                  <span>{customerEmail || 'N/A'}</span>
                </div>
                <div>
                  <span className="font-semibold">State Code : </span>
                  <span>{customerStateCode}</span>
                </div>
              </div>
            </div>

            {/* Right: Shipping Address */}
            <div className="p-2 flex flex-col justify-between">
              <div>
                <div className="font-bold text-[11px] mb-1 underline">
                  Shipping Address (Consignee)
                </div>
                <div className="font-bold text-[11px] text-black uppercase">
                  {shippingName || customerName || 'Party Name'}
                </div>
                <div className="text-[10px] leading-tight text-slate-900 whitespace-pre-line mt-0.5">
                  {shippingAddress || billingAddress || 'Same as billing address'}
                </div>
                {shippingCityState && (
                  <div className="text-[10px] leading-tight text-slate-900 mt-0.5">
                    {shippingCityState}
                  </div>
                )}
              </div>
              <div className="mt-2 pt-1 border-t border-slate-300 space-y-0.5 text-[10px]">
                <div>
                  <span className="font-semibold">State Code : </span>
                  <span>{customerStateCode}</span>
                </div>
                <div className="pt-1">
                  <span className="font-bold">Sales Executive : </span>
                  <span className="font-bold text-black uppercase">{salesman}</span>
                </div>
              </div>
            </div>
          </div>

          {/* 4. ITEMS TABLE */}
          <div className="border-b border-black">
            <table className="w-full border-collapse text-[10.5px]">
              <thead>
                <tr className="border-b border-black font-bold text-center bg-slate-50">
                  <th className="py-1.5 px-2 border-r border-black w-10">S No</th>
                  <th className="py-1.5 px-3 border-r border-black text-left">Description of Goods</th>
                  <th className="py-1.5 px-2 border-r border-black w-24">HSN / SAC</th>
                  <th className="py-1.5 px-2 border-r border-black w-16 text-right">Qty</th>
                  <th className="py-1.5 px-2 border-r border-black w-14 text-center">Unit</th>
                  <th className="py-1.5 px-2 border-r border-black w-24 text-right">Item Rate</th>
                  <th className="py-1.5 px-3 w-28 text-right">Amount (INR)</th>
                </tr>
              </thead>
              <tbody>
                {calculation.items.map((item, idx) => (
                  <tr key={idx} className="align-top">
                    <td className="py-1.5 px-2 border-r border-black text-center font-medium">
                      {idx + 1}
                    </td>
                    <td className="py-1.5 px-3 border-r border-black font-medium text-black">
                      {item.description}
                    </td>
                    <td className="py-1.5 px-2 border-r border-black text-center font-mono">
                      {item.hsnCode || '39172110'}
                    </td>
                    <td className="py-1.5 px-2 border-r border-black text-right font-mono">
                      {item.quantity.toFixed(2)}
                    </td>
                    <td className="py-1.5 px-2 border-r border-black text-center text-slate-700">
                      {item.unit || 'Pcs'}
                    </td>
                    <td className="py-1.5 px-2 border-r border-black text-right font-mono">
                      {item.unitPrice.toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                    <td className="py-1.5 px-3 text-right font-mono font-semibold">
                      {item.taxableValue.toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                  </tr>
                ))}

                {/* Filler spacer row for balanced A4 presentation */}
                {calculation.items.length <= 2 && (
                  <tr>
                    <td className="h-24 border-r border-black"></td>
                    <td className="border-r border-black"></td>
                    <td className="border-r border-black"></td>
                    <td className="border-r border-black"></td>
                    <td className="border-r border-black"></td>
                    <td className="border-r border-black"></td>
                    <td></td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr className="border-t border-black font-bold bg-slate-50">
                  <td colSpan={3} className="py-1.5 px-3 border-r border-black text-center font-bold">
                    Total
                  </td>
                  <td className="py-1.5 px-2 border-r border-black text-right font-mono font-bold">
                    {totalQty.toFixed(2)}
                  </td>
                  <td className="py-1.5 px-2 border-r border-black"></td>
                  <td className="py-1.5 px-2 border-r border-black"></td>
                  <td className="py-1.5 px-3 text-right font-mono font-bold">
                    {calculation.subtotal.toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* 5. TAX BREAKDOWN & BILL SUMMARY SECTION */}
          <div className="grid grid-cols-12 border-b border-black text-[10px]">
            {/* Left 8 Columns: Tax Matrix & Words */}
            <div className="col-span-8 border-r border-black p-2 flex flex-col justify-between space-y-2">
              {/* GST Summary Table */}
              <div>
                <table className="w-full border border-black border-collapse text-center text-[9.5px]">
                  <thead>
                    <tr className="border-b border-black font-bold bg-slate-50">
                      <th className="py-1 px-1 border-r border-black">Tax Rate</th>
                      <th className="py-1 px-1 border-r border-black">Taxable Value</th>
                      <th className="py-1 px-1 border-r border-black">CGST Amount</th>
                      <th className="py-1 px-1 border-r border-black">
                        {isUnionTerritory ? 'UTGST Amount' : 'SGST Amount'}
                      </th>
                      <th className="py-1 px-1 border-r border-black">IGST Amount</th>
                      <th className="py-1 px-1">Total Tax</th>
                    </tr>
                  </thead>
                  <tbody>
                    {calculation.taxSlabs.length > 0 ? (
                      calculation.taxSlabs.map((slab, sIdx) => (
                        <tr key={sIdx}>
                          <td className="py-1 px-1 border-r border-black font-semibold">
                            TAX @ {slab.taxRate}%
                          </td>
                          <td className="py-1 px-1 border-r border-black font-mono">
                            {slab.taxableValue.toLocaleString('en-IN', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </td>
                          <td className="py-1 px-1 border-r border-black font-mono">
                            {slab.cgstAmount.toLocaleString('en-IN', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </td>
                          <td className="py-1 px-1 border-r border-black font-mono">
                            {(isUnionTerritory ? slab.utgstAmount : slab.sgstAmount).toLocaleString('en-IN', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </td>
                          <td className="py-1 px-1 border-r border-black font-mono">
                            {slab.igstAmount.toLocaleString('en-IN', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </td>
                          <td className="py-1 px-1 font-mono font-semibold">
                            {slab.totalTax.toLocaleString('en-IN', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td className="py-1 px-1 border-r border-black font-semibold">TAX @ 18%</td>
                        <td className="py-1 px-1 border-r border-black font-mono">
                          {calculation.subtotal.toLocaleString('en-IN', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>
                        <td className="py-1 px-1 border-r border-black font-mono">
                          {calculation.cgstTotal.toLocaleString('en-IN', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>
                        <td className="py-1 px-1 border-r border-black font-mono">
                          {(isUnionTerritory ? calculation.utgstTotal : calculation.sgstTotal).toLocaleString(
                            'en-IN',
                            { minimumFractionDigits: 2, maximumFractionDigits: 2 }
                          )}
                        </td>
                        <td className="py-1 px-1 border-r border-black font-mono">
                          {calculation.igstTotal.toLocaleString('en-IN', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>
                        <td className="py-1 px-1 font-mono font-semibold">
                          {calculation.totalTax.toLocaleString('en-IN', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Amount in Words & Notes */}
              <div className="space-y-1 text-[10px] leading-tight">
                <div className="font-semibold text-slate-900">
                  Tax Amount (in words) :{' '}
                  <span className="font-bold text-black">{calculation.taxInWords}</span>
                </div>
                <div className="font-semibold text-slate-900">
                  Bill Amount (in words) :{' '}
                  <span className="font-bold text-black">{calculation.amountInWords}</span>
                </div>
                {narration && (
                  <div className="text-[9.5px] pt-1">
                    <span className="font-semibold">Narration : </span>
                    <span>{narration}</span>
                  </div>
                )}
                <div className="text-[9.5px] flex items-center justify-between pt-0.5">
                  <span>
                    <strong className="font-semibold">Order No :</strong> {orderNo || 'N/A'}
                  </span>
                  <span>
                    <strong className="font-semibold">Delivery Challan No :</strong>{' '}
                    {deliveryChallanNo || 'N/A'}
                  </span>
                </div>
              </div>
            </div>

            {/* Right 4 Columns: Totals Reconciliation */}
            <div className="col-span-4 p-2.5 flex flex-col justify-between text-[10.5px]">
              <div className="space-y-1">
                <div className="flex justify-between">
                  <span className="font-bold">Sub Total</span>
                  <span className="font-mono">
                    {calculation.subtotal.toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="font-bold">Taxable Amount</span>
                  <span className="font-mono">
                    {calculation.subtotal.toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </span>
                </div>

                {!isInterState ? (
                  <>
                    <div className="flex justify-between">
                      <span className="font-semibold">CGST</span>
                      <span className="font-mono">
                        {calculation.cgstTotal.toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-semibold">{isUnionTerritory ? 'UTGST' : 'SGST'}</span>
                      <span className="font-mono">
                        {(isUnionTerritory ? calculation.utgstTotal : calculation.sgstTotal).toLocaleString(
                          'en-IN',
                          { minimumFractionDigits: 2, maximumFractionDigits: 2 }
                        )}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="flex justify-between">
                    <span className="font-semibold">IGST</span>
                    <span className="font-mono">
                      {calculation.igstTotal.toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                )}

                <div className="flex justify-between text-slate-700">
                  <span>Round Off</span>
                  <span className="font-mono">
                    {calculation.roundOff >= 0 ? `+${calculation.roundOff.toFixed(2)}` : calculation.roundOff.toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="flex justify-between items-center pt-2 border-t-2 border-black text-[13px] font-black">
                <span>Bill Total</span>
                <span className="font-mono text-[14px]">
                  ₹
                  {calculation.grandTotal.toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
              </div>
            </div>
          </div>

          {/* 6. BANK DETAILS BANNER */}
          <div className="p-1.5 border-b border-black text-center text-[10px] font-bold tracking-wide uppercase bg-slate-50">
            Bank Details : {BANK_NAME} &nbsp;|&nbsp; A/C: {BANK_ACCOUNT_NO} &nbsp;|&nbsp; Branch:{' '}
            {BANK_BRANCH} &nbsp;|&nbsp; IFSC: {BANK_IFSC} &nbsp;|&nbsp; Beneficiary: {SUPPLIER_NAME}
          </div>

          {/* 7. DECLARATION, TERMS & SIGNATURES */}
          <div className="grid grid-cols-2 text-[10px]">
            {/* Left: Declaration & Terms */}
            <div className="p-2.5 border-r border-black space-y-1.5">
              <div>
                <div className="font-bold underline mb-0.5">Declaration:</div>
                <p className="text-[9.5px] leading-snug">{declarationText}</p>
              </div>
              <div>
                <div className="font-bold underline mb-0.5">Terms and Conditions:</div>
                <div className="text-[9.5px] leading-snug font-medium space-y-0.5">
                  {termsToRender.map((term, tIdx) => (
                    <div key={tIdx}>{term}</div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: Signature Box */}
            <div className="p-2.5 flex flex-col justify-between">
              <div className="text-right font-bold text-[11px] text-black">
                For &nbsp; {SUPPLIER_NAME}
              </div>
              <div className="h-14"></div>
              <div className="flex justify-between text-[10px] font-bold pt-1 border-t border-slate-300">
                <span>Receiver's Signature</span>
                <span>Authorised Signatory</span>
              </div>
            </div>
          </div>
        </div>

        {/* BOTTOM FOOTER */}
        <div className="flex justify-between pt-1 text-[10px] font-medium text-slate-700">
          <span>{titleHeading} &bull; Generated from HB CRM</span>
          <span>Page : 1/1</span>
        </div>
      </div>
    );
  }
);

QuotationDocumentSheet.displayName = 'QuotationDocumentSheet';
