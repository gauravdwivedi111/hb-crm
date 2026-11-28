import React, { useState, useRef } from 'react';
import {
  X,
  Printer,
  MessageSquare,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  Sliders,
  ChevronDown,
  ChevronUp,
  Download,
  Loader2,
  PackageCheck,
  FileCheck,
  GitBranch,
  ShieldAlert,
} from 'lucide-react';
import { Quotation, QuotationLineItem } from '../types/api.types';
import { api } from '../services/api';
import { downloadQuotationPdf, shareQuotationPdfViaWhatsApp } from '../utils/pdfGenerator';
import {
  QuotationDocumentSheet,
  DocumentType,
} from './QuotationDocumentSheet';
import { calculateDocumentFinancials } from '../utils/taxCalculator';

interface ViewQuotationModalProps {
  quotation: Quotation | null;
  isOpen: boolean;
  onClose: () => void;
  onStatusUpdated?: () => void;
}

function formatDateDDMMYYYY(dateString?: string | null): string {
  if (!dateString) return new Date().toLocaleDateString('en-GB');
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return new Date().toLocaleDateString('en-GB');
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  } catch {
    return new Date().toLocaleDateString('en-GB');
  }
}

export const ViewQuotationModal: React.FC<ViewQuotationModalProps> = ({
  quotation,
  isOpen,
  onClose,
  onStatusUpdated,
}) => {
  if (!isOpen || !quotation) return null;

  return (
    <ViewQuotationModalContent
      quotation={quotation}
      onClose={onClose}
      onStatusUpdated={onStatusUpdated}
    />
  );
};

interface ViewQuotationModalContentProps {
  quotation: Quotation;
  onClose: () => void;
  onStatusUpdated?: () => void;
}

const ViewQuotationModalContent: React.FC<ViewQuotationModalContentProps> = ({
  quotation,
  onClose,
  onStatusUpdated,
}) => {
  const sheetRef = useRef<HTMLDivElement>(null);

  // Parse items and existing metadata safely
  let rawItems: QuotationLineItem[] = [];
  let savedMetadata: Record<string, unknown> = {};

  if (Array.isArray(quotation.items)) {
    rawItems = quotation.items as QuotationLineItem[];
  } else if (quotation.items && typeof quotation.items === 'object') {
    savedMetadata = quotation.items as Record<string, unknown>;
    rawItems = (
      savedMetadata.lineItems ||
      savedMetadata.items ||
      []
    ) as QuotationLineItem[];
  } else if (typeof quotation.items === 'string') {
    try {
      const parsed = JSON.parse(quotation.items);
      if (Array.isArray(parsed)) {
        rawItems = parsed;
      } else if (parsed && typeof parsed === 'object') {
        savedMetadata = parsed;
        rawItems = (parsed.lineItems || parsed.items || []) as QuotationLineItem[];
      }
    } catch {
      rawItems = [];
    }
  }

  // Fallback line item if quotation has amount but no items
  if (rawItems.length === 0 && Number(quotation.amount || 0) > 0) {
    const totalAmt = Number(quotation.amount);
    const taxableFallback = quotation.subtotal != null ? Number(quotation.subtotal) : totalAmt / 1.18;
    rawItems = [
      {
        description: quotation.notes || 'Industrial Materials & Construction Chemicals',
        hsnCode: '39172110',
        quantity: 1,
        unitPrice: Math.round(taxableFallback * 100) / 100,
        taxRate: 18,
        unit: 'Lot',
      },
    ];
  }

  // Document Type State
  const initialDocType = (
    (savedMetadata.documentType as DocumentType) || 'QUOTATION'
  ) as DocumentType;
  const [docType, setDocType] = useState<DocumentType>(initialDocType);

  // Document Fields State
  const [showCustomizer, setShowCustomizer] = useState(false);
  const [showValidationDetails, setShowValidationDetails] = useState(false);
  const [invoiceNo, setInvoiceNo] = useState(quotation.quotationNumber || 'HBPI/0634/26-27');
  const [invoiceDate, setInvoiceDate] = useState(formatDateDDMMYYYY(quotation.createdAt));
  const [validUntilDate, setValidUntilDate] = useState(
    quotation.validUntil ? formatDateDDMMYYYY(quotation.validUntil) : ''
  );
  const [refNo, setRefNo] = useState(
    quotation.enquiry?.enquiryCode ? `REF BY ${quotation.enquiry.enquiryCode}` : 'REF BY ASHOK SIR'
  );
  const [refDate, setRefDate] = useState(formatDateDDMMYYYY(quotation.createdAt));
  const [supplierCode, setSupplierCode] = useState('');
  const [dispatchThrough, setDispatchThrough] = useState('Road Transport');
  const [modeOfPayment, setModeOfPayment] = useState('100% ADVANCE');
  const [destination, setDestination] = useState(
    quotation.enquiry?.customer?.location || quotation.enquiry?.companyName || 'PUNE'
  );
  const [ewayBill, setEwayBill] = useState('| Dated //');
  const [distance, setDistance] = useState('');
  const [placeOfSupply, setPlaceOfSupply] = useState(
    (savedMetadata.placeOfSupply as string) || 'Maharashtra'
  );
  const [placeOfSupplyStateCode, setPlaceOfSupplyStateCode] = useState(
    (savedMetadata.placeOfSupplyStateCode as string) ||
      (quotation.enquiry?.customer?.gstNumber
        ? quotation.enquiry.customer.gstNumber.substring(0, 2)
        : '27')
  );
  const [billType, setBillType] = useState('Credit');
  const [applyRoundOff, setApplyRoundOff] = useState(
    savedMetadata.roundOff !== undefined ? Boolean(savedMetadata.roundOff) : true
  );

  // Customer / Shipping info
  const [customerName, setCustomerName] = useState(
    quotation.companyName || quotation.customerName || quotation.enquiry?.customer?.name || 'Party Name'
  );
  const [billingAddress, setBillingAddress] = useState(
    quotation.enquiry?.customer?.location
      ? `${quotation.enquiry.customer.location}, Pune, Maharashtra, 412115`
      : 'Plot No. 403, Phase 2, Mulshi Pune, Maharashtra, 412115'
  );
  const [billingCityState, setBillingCityState] = useState('PUNE, Maharashtra - 412115, India');
  const [customerGstin, setCustomerGstin] = useState(
    quotation.enquiry?.customer?.gstNumber || '27DARPD4486D1ZG'
  );
  const [customerPhone, setCustomerPhone] = useState(
    quotation.customerPhone || quotation.enquiry?.phone || '9922248387'
  );
  const [customerEmail, setCustomerEmail] = useState(
    quotation.enquiry?.email || 'Pandudhanawat111@gmail.Com'
  );
  const [customerStateCode, setCustomerStateCode] = useState(
    placeOfSupplyStateCode || '27'
  );

  const [shippingName, setShippingName] = useState(
    quotation.companyName || quotation.customerName || 'Party Name'
  );
  const [shippingAddress, setShippingAddress] = useState(
    quotation.enquiry?.customer?.location
      ? `SITE- ${quotation.enquiry.customer.location.toUpperCase()}-411014`
      : 'SITE- VIMAN NAGAR-411014'
  );
  const [shippingCityState, setShippingCityState] = useState('PUNE, Maharashtra - 411014, India');
  const [salesman, setSalesman] = useState(
    quotation.createdBy?.name?.toUpperCase() || 'RAJSHREE'
  );

  const [narration, setNarration] = useState(
    `Estimate Generated for Party ${customerName}`
  );
  const [orderNo, setOrderNo] = useState(
    quotation.enquiry?.enquiryCode ? `REF. BY ${quotation.enquiry.enquiryCode}` : 'REF. BY ASHOK SIR'
  );
  const [deliveryChallanNo, setDeliveryChallanNo] = useState('');

  // Live Financial Calculation & Validation using the Decimal Financial Engine
  const liveCalculation = calculateDocumentFinancials({
    items: rawItems.map((it) => ({
      description: it.description,
      hsnCode: it.hsnCode || it.hsn,
      quantity: it.quantity,
      unitPrice: it.unitPrice,
      taxRate: it.taxRate,
      unit: it.unit,
    })),
    placeOfSupplyStateCode: placeOfSupplyStateCode || customerStateCode,
    placeOfSupplyName: placeOfSupply,
    customerGstin,
    applyRoundOff,
  });

  const blockingErrors = liveCalculation.validationErrors;
  const warnings = [...liveCalculation.validationWarnings];

  // Quotation Validity Logic
  const now = new Date();
  let validityStatus: 'ACTIVE' | 'EXPIRING_SOON' | 'EXPIRED' = 'ACTIVE';
  let validityDaysRemaining: number | null = null;
  if (quotation.validUntil) {
    const vDate = new Date(quotation.validUntil);
    const diffTime = vDate.getTime() - now.getTime();
    validityDaysRemaining = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    if (diffTime < 0) {
      validityStatus = 'EXPIRED';
      warnings.push(`Quotation validity expired on ${formatDateDDMMYYYY(quotation.validUntil)}.`);
    } else if (validityDaysRemaining <= 3) {
      validityStatus = 'EXPIRING_SOON';
      warnings.push(`Quotation will expire in ${validityDaysRemaining} day(s).`);
    }
  }

  // Revision State
  const [isCreatingRevision, setIsCreatingRevision] = useState(false);
  const [revisionNote, setRevisionNote] = useState('');
  const [showRevisionModal, setShowRevisionModal] = useState(false);

  // Convert to Sales Order State
  const [isConvertingOrder, setIsConvertingOrder] = useState(false);
  const [convertedOrderNumber, setConvertedOrderNumber] = useState<string | null>(null);

  // PDF & WhatsApp State
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [whatsappNotice, setWhatsappNotice] = useState<{
    show: boolean;
    phone: string;
    pdfDownloaded: boolean;
    publicUrl: string;
  } | null>(null);

  const handleCreateRevision = async () => {
    try {
      setIsCreatingRevision(true);
      const revised = await api.quotations.createRevision(quotation.id, {
        documentType: docType,
        items: rawItems,
        notes: revisionNote.trim() || undefined,
        customerName,
        customerPhone,
        companyName: customerName,
        billingAddress,
        shippingAddress,
        customerGstin,
        placeOfSupplyStateCode,
        placeOfSupplyName: placeOfSupply,
        applyRoundOff,
      });

      alert(`Revision created successfully: ${revised.quotationNumber}!`);
      setShowRevisionModal(false);
      if (onStatusUpdated) onStatusUpdated();
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create revision';
      alert(`Error creating revision: ${msg}`);
    } finally {
      setIsCreatingRevision(false);
    }
  };

  const handleConvertToSalesOrder = async () => {
    try {
      setIsConvertingOrder(true);
      const order = await api.salesOrders.create({
        quotationId: quotation.id,
        customerName,
        customerPhone,
        companyName: customerName,
        billingAddress,
        shippingAddress,
        customerGstin,
      });
      setConvertedOrderNumber(order.orderNumber || 'SO Created');
      if (onStatusUpdated) onStatusUpdated();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create sales order';
      alert(`Error creating Sales Order: ${msg}`);
    } finally {
      setIsConvertingOrder(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    if (blockingErrors.length > 0) {
      alert(`Cannot generate PDF. Please fix the following blocking errors:\n${blockingErrors.join('\n')}`);
      return;
    }

    const sheetEl = document.getElementById('quotation-printable-sheet');
    if (!sheetEl) return;
    try {
      setIsDownloadingPdf(true);
      const safeQuoteNum = (invoiceNo || 'HBPI').replace(/[^a-zA-Z0-9_-]/g, '_');
      const filename = `HB_Polytech_${docType}_${safeQuoteNum}.pdf`;
      await downloadQuotationPdf(sheetEl, filename);
    } catch (err) {
      console.error('Failed to download PDF:', err);
      window.print();
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleWhatsApp = async () => {
    if (blockingErrors.length > 0) {
      alert(`Cannot send quotation. Please fix the following blocking errors:\n${blockingErrors.join('\n')}`);
      return;
    }

    const rawPhone = customerPhone || quotation.customerPhone || quotation.enquiry?.phone || '';
    const phoneDigits = rawPhone.replace(/\D/g, '');
    const targetPhone = phoneDigits.length === 10 ? `91${phoneDigits}` : phoneDigits;
    const publicPdfUrl = `${window.location.origin}/quote/${quotation.id}`;

    let itemsSummary = '';
    if (rawItems.length > 0) {
      itemsSummary = rawItems
        .map(
          (item, i) =>
            `${i + 1}. *${item.description || 'Item'}* (HSN: ${item.hsnCode || item.hsn || '39172110'}) | Qty: ${item.quantity} | Rate: ₹${Number(item.unitPrice).toLocaleString('en-IN', { minimumFractionDigits: 2 })} = ₹${Number(item.quantity * item.unitPrice).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
        )
        .join('\n');
    }

    const docTitleText =
      docType === 'QUOTATION'
        ? 'COMMERCIAL QUOTATION'
        : docType === 'PROFORMA_INVOICE'
        ? 'PROFORMA INVOICE'
        : 'TAX INVOICE';

    const message = [
      `*HB POLYTECH INDUSTRIES*`,
      `*${docTitleText}*`,
      `GSTIN: 27BAUPD5356D1ZK | PAN: BAUPD5356D`,
      `---------------------------------------`,
      `*Doc Ref No:* ${invoiceNo}`,
      `*Date:* ${invoiceDate}`,
      `*Ref / PO No:* ${refNo || 'N/A'}`,
      `*Client:* ${customerName}`,
      `*Destination:* ${destination}`,
      `*GSTIN:* ${customerGstin || 'URP'}`,
      `---------------------------------------`,
      `📄 *Download / View Official Formatted PDF Online:*`,
      publicPdfUrl,
      `---------------------------------------`,
      `*Itemized Specifications:*`,
      itemsSummary || 'Industrial Materials & Construction Chemicals.',
      `---------------------------------------`,
      `*Taxable Sub Total:* ₹${liveCalculation.subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
      !liveCalculation.isInterState
        ? `*CGST:* ₹${liveCalculation.cgstTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}\n*${liveCalculation.isUnionTerritory ? 'UTGST' : 'SGST'}:* ₹${(liveCalculation.isUnionTerritory ? liveCalculation.utgstTotal : liveCalculation.sgstTotal).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
        : `*IGST:* ₹${liveCalculation.igstTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
      liveCalculation.roundOff !== 0
        ? `*Round Off:* ${liveCalculation.roundOff >= 0 ? `+₹${liveCalculation.roundOff.toFixed(2)}` : `-₹${Math.abs(liveCalculation.roundOff).toFixed(2)}`}`
        : null,
      `*Grand Total:* ₹${liveCalculation.grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
      `*(${liveCalculation.amountInWords})*`,
      `---------------------------------------`,
      `*Bank Details for Payment:*`,
      `AXIS BANK | A/C: 921030005804008 | IFSC: UTIB0003144 | Branch: RAVET | HB POLYTECH INDUSTRIES`,
      `---------------------------------------`,
      `*Terms & Conditions:*`,
      `1) 100% ADVANCE PAYMENTS.`,
      `2) TRANSPORT EXTRA.`,
      `3) RATE VALID ONLY FOR 10 DAYS.`,
      `---------------------------------------`,
      `*Sales Executive:* ${salesman}`,
      `Contact: 8956117811 | hbpolytechind@gmail.com`,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      setIsGeneratingPdf(true);
      const sheetEl = document.getElementById('quotation-printable-sheet');
      const safeQuoteNum = (invoiceNo || 'HBPI').replace(/[^a-zA-Z0-9_-]/g, '_');
      const filename = `HB_Polytech_${docType}_${safeQuoteNum}.pdf`;

      if (sheetEl) {
        const result = await shareQuotationPdfViaWhatsApp(sheetEl, filename, targetPhone, message);
        setWhatsappNotice({
          show: true,
          phone: targetPhone,
          pdfDownloaded: result.pdfDownloaded,
          publicUrl: publicPdfUrl,
        });
      } else {
        const encoded = encodeURIComponent(message);
        window.open(`https://wa.me/${targetPhone}?text=${encoded}`, '_blank');
      }

      await api.quotations.markWhatsAppSent(quotation.id);
      if (onStatusUpdated) onStatusUpdated();
    } catch (err) {
      console.error('Failed to dispatch via WhatsApp:', err);
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const renderBadge = (status: string) => {
    switch (status) {
      case 'ACCEPTED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
            <CheckCircle2 className="w-3.5 h-3.5" /> Accepted
          </span>
        );
      case 'SENT':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800 border border-blue-300">
            <Clock className="w-3.5 h-3.5" /> Sent
          </span>
        );
      case 'REVISED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-100 text-purple-800 border border-purple-300">
            <GitBranch className="w-3.5 h-3.5" /> Revised
          </span>
        );
      case 'REJECTED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-300">
            <XCircle className="w-3.5 h-3.5" /> Rejected
          </span>
        );
      case 'EXPIRED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
            <AlertTriangle className="w-3.5 h-3.5" /> Expired
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-800 border border-slate-300">
            Draft
          </span>
        );
    }
  };

  return (
    <>
      {/* Print Specific CSS to ensure clean A4 page print */}
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 6mm 8mm;
          }
          body * {
            visibility: hidden;
          }
          #quotation-printable-sheet, #quotation-printable-sheet * {
            visibility: visible;
          }
          #quotation-printable-sheet {
            position: absolute;
            left: 0;
            top: 0;
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            box-shadow: none !important;
            border: none !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
        <div className="bg-slate-100 rounded-2xl shadow-2xl border border-slate-300 max-w-4xl w-full my-6 overflow-hidden flex flex-col max-h-[96vh]">
          {/* Modal Header Toolbar (Hidden when printing) */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-slate-200 bg-white no-print shrink-0">
            {/* Left: Number, Badges, Document Type Selector */}
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-sm sm:text-base font-extrabold text-slate-900">
                {invoiceNo}
              </span>

              {renderBadge(quotation.status)}

              {/* Validity Badge */}
              {validityStatus === 'EXPIRED' ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-800 border border-rose-300">
                  <AlertTriangle className="w-3 h-3" /> Expired
                </span>
              ) : validityStatus === 'EXPIRING_SOON' ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 border border-amber-300">
                  <Clock className="w-3 h-3" /> Expiring in {validityDaysRemaining}d
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Active
                </span>
              )}

              {/* Document Type Switcher */}
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setDocType('QUOTATION')}
                  className={`px-2 py-1 rounded-md transition-all cursor-pointer ${
                    docType === 'QUOTATION'
                      ? 'bg-brand-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Quotation
                </button>
                <button
                  type="button"
                  onClick={() => setDocType('PROFORMA_INVOICE')}
                  className={`px-2 py-1 rounded-md transition-all cursor-pointer ${
                    docType === 'PROFORMA_INVOICE'
                      ? 'bg-brand-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Proforma
                </button>
                <button
                  type="button"
                  onClick={() => setDocType('TAX_INVOICE')}
                  className={`px-2 py-1 rounded-md transition-all cursor-pointer ${
                    docType === 'TAX_INVOICE'
                      ? 'bg-brand-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Tax Invoice
                </button>
              </div>

              {/* Validation Status Pill */}
              <button
                type="button"
                onClick={() => setShowValidationDetails(!showValidationDetails)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                  blockingErrors.length > 0
                    ? 'bg-rose-50 text-rose-700 border-rose-300'
                    : warnings.length > 0
                    ? 'bg-amber-50 text-amber-800 border-amber-300'
                    : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                }`}
              >
                {blockingErrors.length > 0 ? (
                  <>
                    <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
                    <span>{blockingErrors.length} Errors</span>
                  </>
                ) : warnings.length > 0 ? (
                  <>
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                    <span>{warnings.length} Notices</span>
                  </>
                ) : (
                  <>
                    <FileCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Verified GST</span>
                  </>
                )}
              </button>
            </div>

            {/* Right: Actions */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCustomizer(!showCustomizer)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold border border-slate-200 shadow-2xs transition-colors cursor-pointer"
                title="Tweak document fields before generating"
              >
                <Sliders className="w-3.5 h-3.5 text-slate-600" />
                <span>Customize</span>
                {showCustomizer ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>

              {/* Create Revision Button */}
              <button
                type="button"
                onClick={() => setShowRevisionModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 rounded-xl text-xs font-semibold border border-purple-200 shadow-2xs transition-colors cursor-pointer"
                title="Create formal revision (e.g. QT-1036-R1)"
              >
                <GitBranch className="w-3.5 h-3.5 text-purple-600" />
                <span>Revise Quote</span>
              </button>

              {/* WhatsApp Button */}
              <button
                type="button"
                disabled={isGeneratingPdf || blockingErrors.length > 0}
                onClick={handleWhatsApp}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                title="Send formatted PDF & official quote on WhatsApp"
              >
                {isGeneratingPdf ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <MessageSquare className="w-3.5 h-3.5" />
                )}
                <span>{isGeneratingPdf ? 'Preparing...' : 'Send WhatsApp'}</span>
              </button>

              {/* Download PDF Button */}
              <button
                type="button"
                disabled={isDownloadingPdf || blockingErrors.length > 0}
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                title="Download official PDF file"
              >
                {isDownloadingPdf ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>{isDownloadingPdf ? 'Generating...' : 'Download PDF'}</span>
              </button>

              {/* Print Button */}
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-slate-600" />
                <span>Print</span>
              </button>

              {/* Convert to Sales Order */}
              {convertedOrderNumber ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 text-indigo-700 border border-indigo-300 rounded-xl text-xs font-bold">
                  <PackageCheck className="w-3.5 h-3.5 text-indigo-600" />
                  {convertedOrderNumber}
                </span>
              ) : (
                <button
                  type="button"
                  disabled={isConvertingOrder}
                  onClick={handleConvertToSalesOrder}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                  title="Convert this quote into a confirmed Sales Order"
                >
                  {isConvertingOrder ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <PackageCheck className="w-3.5 h-3.5" />
                  )}
                  <span>{isConvertingOrder ? 'Converting...' : 'Convert to Order'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-200 transition-colors cursor-pointer ml-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Validation Drawer / Banner */}
          {showValidationDetails && (
            <div className="mx-5 my-2.5 p-3.5 bg-white border border-slate-300 rounded-xl text-xs shadow-xs no-print space-y-2">
              <div className="flex items-center justify-between font-bold text-slate-900 border-b border-slate-200 pb-1.5">
                <span>Smart Pre-Generation Compliance Checklist</span>
                <button
                  type="button"
                  onClick={() => setShowValidationDetails(false)}
                  className="text-slate-400 hover:text-slate-600 text-xs"
                >
                  Hide
                </button>
              </div>

              {blockingErrors.length > 0 && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-900">
                  <div className="font-bold flex items-center gap-1.5 mb-1 text-rose-700">
                    <ShieldAlert className="w-4 h-4" />
                    <span>Blocking Errors ({blockingErrors.length}) - Must resolve before download/dispatch:</span>
                  </div>
                  <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                    {blockingErrors.map((err, idx) => (
                      <li key={idx}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              {warnings.length > 0 && (
                <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-amber-900">
                  <div className="font-bold flex items-center gap-1.5 mb-1 text-amber-800">
                    <AlertTriangle className="w-4 h-4" />
                    <span>Compliance Recommendations & Warnings ({warnings.length}):</span>
                  </div>
                  <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                    {warnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {blockingErrors.length === 0 && warnings.length === 0 && (
                <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-[11px] flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>All financial calculations, GST rates, Place of Supply, and document totals are 100% verified.</span>
                </div>
              )}
            </div>
          )}

          {/* Sales Order Conversion Banner */}
          {convertedOrderNumber && (
            <div className="mx-5 my-2.5 p-3.5 bg-indigo-50 border border-indigo-200 rounded-xl text-xs text-indigo-950 flex items-center justify-between gap-3 shadow-xs no-print">
              <div className="flex items-center gap-2">
                <PackageCheck className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>
                  Converted to Sales Order <strong className="font-bold">{convertedOrderNumber}</strong>! You can now track packing, transport, and dispatch under <strong>Sales Orders</strong>.
                </span>
              </div>
            </div>
          )}

          {/* WhatsApp Success Notice */}
          {whatsappNotice && whatsappNotice.show && (
            <div className="mx-5 my-2.5 p-3.5 bg-emerald-50 border border-emerald-300 rounded-xl text-xs text-emerald-950 flex items-start justify-between gap-3 shadow-xs no-print">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-emerald-900 text-xs">
                    WhatsApp Chat Opened & Formatted PDF Prepared!
                  </div>
                  <div className="text-[11px] text-emerald-800 mt-1 leading-relaxed">
                    1. The official formatted PDF was prepared and downloaded.<br />
                    2. WhatsApp chat with <strong>+{whatsappNotice.phone}</strong> has opened with the proposal text.<br />
                    3. Direct online client link: <a href={whatsappNotice.publicUrl} target="_blank" rel="noreferrer" className="underline font-semibold text-emerald-900">{whatsappNotice.publicUrl}</a>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWhatsappNotice(null)}
                className="text-emerald-700 hover:text-emerald-900 p-1"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Quick Customizer Drawer (Hidden when printing) */}
          {showCustomizer && (
            <div className="p-4 bg-slate-50 border-b border-slate-200 text-xs no-print space-y-3 max-h-72 overflow-y-auto">
              <div className="font-bold text-slate-800 flex items-center justify-between">
                <span>Invoice & Reference Customizer</span>
                <span className="text-[11px] text-slate-500 font-normal">Changes update live in the document sheet below</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Doc Number</label>
                  <input
                    type="text"
                    value={invoiceNo}
                    onChange={(e) => setInvoiceNo(e.target.value)}
                    className="w-full px-2.5 py-1 border border-slate-300 rounded bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Doc Date</label>
                  <input
                    type="text"
                    value={invoiceDate}
                    onChange={(e) => setInvoiceDate(e.target.value)}
                    className="w-full px-2.5 py-1 border border-slate-300 rounded bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Valid Until Date</label>
                  <input
                    type="text"
                    value={validUntilDate}
                    onChange={(e) => setValidUntilDate(e.target.value)}
                    className="w-full px-2.5 py-1 border border-slate-300 rounded bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Ref / PO No</label>
                  <input
                    type="text"
                    value={refNo}
                    onChange={(e) => setRefNo(e.target.value)}
                    className="w-full px-2.5 py-1 border border-slate-300 rounded bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Supplier Code</label>
                  <input
                    type="text"
                    value={supplierCode}
                    onChange={(e) => setSupplierCode(e.target.value)}
                    className="w-full px-2.5 py-1 border border-slate-300 rounded bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Mode/Terms of Payment</label>
                  <input
                    type="text"
                    value={modeOfPayment}
                    onChange={(e) => setModeOfPayment(e.target.value)}
                    className="w-full px-2.5 py-1 border border-slate-300 rounded bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Place of Supply (State)</label>
                  <input
                    type="text"
                    value={placeOfSupply}
                    onChange={(e) => setPlaceOfSupply(e.target.value)}
                    className="w-full px-2.5 py-1 border border-slate-300 rounded bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">State Code (01-38)</label>
                  <input
                    type="text"
                    value={placeOfSupplyStateCode}
                    onChange={(e) => {
                      setPlaceOfSupplyStateCode(e.target.value);
                      setCustomerStateCode(e.target.value);
                    }}
                    className="w-full px-2.5 py-1 border border-slate-300 rounded bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Customer / Party Name</label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => {
                      setCustomerName(e.target.value);
                      setNarration(`Estimate Generated for Party ${e.target.value}`);
                    }}
                    className="w-full px-2.5 py-1 border border-slate-300 rounded bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Customer GSTIN</label>
                  <input
                    type="text"
                    value={customerGstin}
                    onChange={(e) => setCustomerGstin(e.target.value.toUpperCase())}
                    className="w-full px-2.5 py-1 border border-slate-300 rounded bg-white text-slate-900 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Customer Phone</label>
                  <input
                    type="text"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="w-full px-2.5 py-1 border border-slate-300 rounded bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Sales Executive</label>
                  <input
                    type="text"
                    value={salesman}
                    onChange={(e) => setSalesman(e.target.value)}
                    className="w-full px-2.5 py-1 border border-slate-300 rounded bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Ref / PO Date</label>
                  <input
                    type="text"
                    value={refDate}
                    onChange={(e) => setRefDate(e.target.value)}
                    className="w-full px-2.5 py-1 border border-slate-300 rounded bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Dispatch Through</label>
                  <input
                    type="text"
                    value={dispatchThrough}
                    onChange={(e) => setDispatchThrough(e.target.value)}
                    className="w-full px-2.5 py-1 border border-slate-300 rounded bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Destination</label>
                  <input
                    type="text"
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    className="w-full px-2.5 py-1 border border-slate-300 rounded bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Eway Bill</label>
                  <input
                    type="text"
                    value={ewayBill}
                    onChange={(e) => setEwayBill(e.target.value)}
                    className="w-full px-2.5 py-1 border border-slate-300 rounded bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Distance</label>
                  <input
                    type="text"
                    value={distance}
                    onChange={(e) => setDistance(e.target.value)}
                    className="w-full px-2.5 py-1 border border-slate-300 rounded bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Bill Type</label>
                  <input
                    type="text"
                    value={billType}
                    onChange={(e) => setBillType(e.target.value)}
                    className="w-full px-2.5 py-1 border border-slate-300 rounded bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Billing Address</label>
                  <input
                    type="text"
                    value={billingAddress}
                    onChange={(e) => setBillingAddress(e.target.value)}
                    className="w-full px-2.5 py-1 border border-slate-300 rounded bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Billing City & State</label>
                  <input
                    type="text"
                    value={billingCityState}
                    onChange={(e) => setBillingCityState(e.target.value)}
                    className="w-full px-2.5 py-1 border border-slate-300 rounded bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Customer Email</label>
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    className="w-full px-2.5 py-1 border border-slate-300 rounded bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Shipping Party Name</label>
                  <input
                    type="text"
                    value={shippingName}
                    onChange={(e) => setShippingName(e.target.value)}
                    className="w-full px-2.5 py-1 border border-slate-300 rounded bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Shipping Address</label>
                  <input
                    type="text"
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    className="w-full px-2.5 py-1 border border-slate-300 rounded bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Shipping City & State</label>
                  <input
                    type="text"
                    value={shippingCityState}
                    onChange={(e) => setShippingCityState(e.target.value)}
                    className="w-full px-2.5 py-1 border border-slate-300 rounded bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Order No.</label>
                  <input
                    type="text"
                    value={orderNo}
                    onChange={(e) => setOrderNo(e.target.value)}
                    className="w-full px-2.5 py-1 border border-slate-300 rounded bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Delivery Challan No.</label>
                  <input
                    type="text"
                    value={deliveryChallanNo}
                    onChange={(e) => setDeliveryChallanNo(e.target.value)}
                    className="w-full px-2.5 py-1 border border-slate-300 rounded bg-white text-slate-900"
                  />
                </div>
                <div className="flex items-center gap-2 pt-5">
                  <input
                    type="checkbox"
                    id="roundOffCheckbox"
                    checked={applyRoundOff}
                    onChange={(e) => setApplyRoundOff(e.target.checked)}
                    className="w-4 h-4 text-brand-600 rounded border-slate-300"
                  />
                  <label htmlFor="roundOffCheckbox" className="text-slate-700 font-medium cursor-pointer">
                    Apply Round Off (nearest ₹1)
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* Revision Prompt Modal */}
          {showRevisionModal && (
            <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/50 backdrop-blur-2xs">
              <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-5 space-y-4">
                <div className="flex items-center justify-between border-b pb-2">
                  <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                    <GitBranch className="w-4 h-4 text-purple-600" />
                    Create New Quotation Revision
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowRevisionModal(false)}
                    className="text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  This will generate a formal revision of quotation <strong>{invoiceNo}</strong> (e.g. <strong>{invoiceNo}-R1</strong>). The current historical quotation will be preserved and marked as <strong>REVISED</strong>.
                </p>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Revision Reason / Client Change Notes:
                  </label>
                  <textarea
                    rows={3}
                    value={revisionNote}
                    onChange={(e) => setRevisionNote(e.target.value)}
                    placeholder="e.g. Client requested 5% discount on rate, or adjusted quantities..."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowRevisionModal(false)}
                    className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isCreatingRevision}
                    onClick={handleCreateRevision}
                    className="px-4 py-1.5 text-xs bg-purple-600 hover:bg-purple-700 text-white rounded-lg font-bold shadow-xs flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {isCreatingRevision ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                    <span>Generate Revision</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Printable Document Container */}
          <div className="overflow-y-auto p-3 sm:p-6 bg-slate-200/50 flex justify-center">
            <QuotationDocumentSheet
              ref={sheetRef}
              documentType={docType}
              invoiceNo={invoiceNo}
              invoiceDate={invoiceDate}
              validUntilDate={validUntilDate}
              refNo={refNo}
              refDate={refDate}
              supplierCode={supplierCode}
              modeOfPayment={modeOfPayment}
              dispatchThrough={dispatchThrough}
              destination={destination}
              distance={distance}
              placeOfSupply={placeOfSupply}
              placeOfSupplyStateCode={placeOfSupplyStateCode}
              billType={billType}
              ewayBill={ewayBill}
              orderNo={orderNo}
              deliveryChallanNo={deliveryChallanNo}
              customerName={customerName}
              billingAddress={billingAddress}
              billingCityState={billingCityState}
              customerGstin={customerGstin}
              customerPhone={customerPhone}
              customerEmail={customerEmail}
              customerStateCode={customerStateCode}
              shippingName={shippingName}
              shippingAddress={shippingAddress}
              shippingCityState={shippingCityState}
              salesman={salesman}
              items={rawItems}
              applyRoundOff={applyRoundOff}
              narration={narration}
            />
          </div>
        </div>
      </div>
    </>
  );
};
