import React, { useState, useEffect } from 'react';
import {
  X,
  Plus,
  Trash2,
  Search,
  Check,
  AlertCircle,
  FileText,
  Calculator,
  Calendar,
  Building2,
  Phone,
  MessageSquare,
  Loader2,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  Enquiry,
  Quotation,
  QuotationLineItem,
  CreateQuotationPayload,
  Product,
} from '../types/api.types';
import { calculateDocumentFinancials } from '../utils/taxCalculator';

interface CreateQuotationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (quotation: Quotation) => void;
  initialEnquiryCode?: string;
  initialEnquiryId?: string;
}

const GST_RATES = [0, 5, 12, 18, 28];
const STANDARD_UNITS = ['Pcs', 'Kg', 'Ltr', 'Box', 'Bag', 'Lot', 'Mtr', 'Sq.Ft'];

const INDIAN_STATES = [
  { code: '27', name: 'Maharashtra' },
  { code: '24', name: 'Gujarat' },
  { code: '07', name: 'Delhi' },
  { code: '29', name: 'Karnataka' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '06', name: 'Haryana' },
  { code: '08', name: 'Rajasthan' },
  { code: '19', name: 'West Bengal' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '36', name: 'Telangana' },
  { code: '37', name: 'Andhra Pradesh' },
  { code: '03', name: 'Punjab' },
  { code: '04', name: 'Chandigarh' },
  { code: '32', name: 'Kerala' },
  { code: '21', name: 'Odisha' },
  { code: '10', name: 'Bihar' },
  { code: '30', name: 'Goa' },
];

export const CreateQuotationModal: React.FC<CreateQuotationModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  initialEnquiryCode = '',
  initialEnquiryId,
}) => {
  const { user } = useAuth();

  // Enquiry Search State
  const [enquiryCode, setEnquiryCode] = useState<string>(initialEnquiryCode);
  const [isFetchingEnquiry, setIsFetchingEnquiry] = useState<boolean>(false);
  const [enquiryError, setEnquiryError] = useState<string | null>(null);
  const [loadedEnquiry, setLoadedEnquiry] = useState<Enquiry | null>(null);

  // Document Type & Place of Supply
  const [documentType, setDocumentType] = useState<'QUOTATION' | 'PROFORMA_INVOICE' | 'TAX_INVOICE'>('QUOTATION');
  const [placeOfSupplyStateCode, setPlaceOfSupplyStateCode] = useState<string>('27');
  const [placeOfSupplyName, setPlaceOfSupplyName] = useState<string>('Maharashtra');
  const [applyRoundOff, setApplyRoundOff] = useState<boolean>(true);

  // Line items state
  const [items, setItems] = useState<QuotationLineItem[]>([
    { description: '', quantity: 1, unitPrice: 0, taxRate: 18, amount: 0, unit: 'Pcs', hsnCode: '39172110' },
  ]);

  // Product Catalog Autocomplete State
  const [activeSearchIndex, setActiveSearchIndex] = useState<number | null>(null);
  const [searchResults, setSearchResults] = useState<Product[]>([]);
  const [isSearchingProducts, setIsSearchingProducts] = useState<boolean>(false);

  // General fields
  const [validityDays, setValidityDays] = useState<number>(10);
  const [terms, setTerms] = useState<string>(
    '1) 100% ADVANCE PAYMENTS.\n2) TRANSPORT EXTRA.\n3) RATE VALID ONLY FOR 10 DAYS.',
  );
  const [notes, setNotes] = useState<string>('');
  const [employeePhone, setEmployeePhone] = useState<string>(user?.phone || '');

  // Submission State
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Auto-fetch if initialEnquiryCode provided
  useEffect(() => {
    if (isOpen) {
      if (initialEnquiryCode) {
        setEnquiryCode(initialEnquiryCode);
        void fetchEnquiryDetails(initialEnquiryCode);
      } else if (initialEnquiryId) {
        void fetchEnquiryById(initialEnquiryId);
      }
    } else {
      // Reset on close
      setEnquiryCode('');
      setLoadedEnquiry(null);
      setEnquiryError(null);
      setSubmitError(null);
      setItems([{ description: '', quantity: 1, unitPrice: 0, taxRate: 18, amount: 0, unit: 'Pcs', hsnCode: '39172110' }]);
      setNotes('');
      setPlaceOfSupplyStateCode('27');
      setPlaceOfSupplyName('Maharashtra');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialEnquiryCode, initialEnquiryId]);

  const updatePlaceOfSupplyFromEnquiry = (enq: Enquiry) => {
    const gstin = enq.gstNumber || enq.customer?.gstNumber;
    if (gstin && gstin.trim().length >= 2) {
      const code = gstin.trim().substring(0, 2);
      const matched = INDIAN_STATES.find((s) => s.code === code);
      if (matched) {
        setPlaceOfSupplyStateCode(matched.code);
        setPlaceOfSupplyName(matched.name);
      }
    }
  };

  const fetchEnquiryById = async (id: string) => {
    setIsFetchingEnquiry(true);
    setEnquiryError(null);
    try {
      const enq = await api.enquiries.getById(id);
      setLoadedEnquiry(enq);
      updatePlaceOfSupplyFromEnquiry(enq);
      if (enq.enquiryCode) {
        setEnquiryCode(enq.enquiryCode);
      }
      if (enq.product) {
        setItems([
          {
            description: enq.product,
            quantity: 1,
            unitPrice: enq.expectedValue ? Number(enq.expectedValue) : 0,
            taxRate: 18,
            amount: enq.expectedValue ? Number(enq.expectedValue) : 0,
            unit: 'Pcs',
            hsnCode: '39172110',
          },
        ]);
      }
    } catch (err) {
      setEnquiryError(err instanceof Error ? err.message : 'Unable to load enquiry details');
    } finally {
      setIsFetchingEnquiry(false);
    }
  };

  const fetchEnquiryDetails = async (codeToFetch: string) => {
    const clean = codeToFetch.trim().toUpperCase();
    if (!clean) return;

    setIsFetchingEnquiry(true);
    setEnquiryError(null);

    try {
      const enq = await api.enquiries.getByCode(clean);
      setLoadedEnquiry(enq);
      updatePlaceOfSupplyFromEnquiry(enq);

      // Pre-fill first item if product is specified on enquiry
      if (enq.product && items.length === 1 && !items[0].description) {
        const val = enq.expectedValue ? Number(enq.expectedValue) : 0;
        setItems([
          {
            description: enq.product,
            quantity: 1,
            unitPrice: val,
            taxRate: 18,
            amount: val,
            unit: 'Pcs',
            hsnCode: '39172110',
          },
        ]);
      }
    } catch (err) {
      setLoadedEnquiry(null);
      setEnquiryError(err instanceof Error ? err.message : `Enquiry with code "${clean}" not found.`);
    } finally {
      setIsFetchingEnquiry(false);
    }
  };

  // Item handlers
  const handleItemChange = (index: number, field: keyof QuotationLineItem, value: string | number) => {
    setItems((prev) => {
      const next = [...prev];
      const item = { ...next[index], [field]: value };
      const qty = Number(item.quantity) || 0;
      const price = Number(item.unitPrice) || 0;
      item.amount = qty * price;
      next[index] = item;
      return next;
    });
  };

  const handleDescriptionChange = (index: number, value: string) => {
    handleItemChange(index, 'description', value);
    if (value.trim().length >= 2) {
      setActiveSearchIndex(index);
      setIsSearchingProducts(true);
      void api.products
        .search(value.trim(), 8)
        .then((res) => {
          setSearchResults(res);
          setIsSearchingProducts(false);
        })
        .catch(() => {
          setIsSearchingProducts(false);
        });
    } else {
      setSearchResults([]);
      setActiveSearchIndex(null);
    }
  };

  const selectProduct = (p: Product, index: number) => {
    setItems((prev) => {
      const next = [...prev];
      const target = { ...next[index] };
      target.description = p.code ? `[${p.code}] ${p.name}` : p.name;
      target.unitPrice = Number(p.unitPrice) || 0;
      target.taxRate = Number(p.taxRate) || 18;
      target.hsn = p.hsnCode || '39172110';
      target.hsnCode = p.hsnCode || '39172110';
      target.unit = p.unit || 'Pcs';
      const qty = Number(target.quantity) || 1;
      target.amount = qty * target.unitPrice;
      next[index] = target;
      return next;
    });
    setActiveSearchIndex(null);
    setSearchResults([]);
  };

  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      { description: '', quantity: 1, unitPrice: 0, taxRate: 18, amount: 0, unit: 'Pcs', hsnCode: '39172110' },
    ]);
  };

  const handleRemoveItem = (index: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  // Decimal Financial Calculation Engine
  const liveCalculation = calculateDocumentFinancials({
    items: items.map((it) => ({
      description: it.description,
      hsnCode: it.hsnCode || it.hsn,
      quantity: Number(it.quantity) || 0,
      unitPrice: Number(it.unitPrice) || 0,
      taxRate: Number(it.taxRate) || 0,
      unit: it.unit || 'Pcs',
    })),
    placeOfSupplyStateCode,
    placeOfSupplyName,
    customerGstin: loadedEnquiry?.gstNumber || loadedEnquiry?.customer?.gstNumber || undefined,
    applyRoundOff,
  });

  const subtotal = liveCalculation.subtotal;
  const totalTax = liveCalculation.totalTax;
  const grandTotal = liveCalculation.grandTotal;

  // Format WhatsApp message text
  const buildWhatsAppText = (quotationNumber?: string, quotationId?: string) => {
    const qNum = quotationNumber || 'QT-XXXX';
    const cName = loadedEnquiry?.customer?.name || loadedEnquiry?.companyName || 'Valued Customer';
    const compName = loadedEnquiry?.companyName || loadedEnquiry?.customer?.companyName || '';
    const code = loadedEnquiry?.enquiryCode || enquiryCode;
    const pdfLink = quotationId ? `${window.location.origin}/quote/${quotationId}` : '';

    const itemLines = items
      .filter((i) => i.description.trim())
      .map(
        (i, idx) =>
          `  ${idx + 1}. *${i.description}* (HSN: ${i.hsnCode || '39172110'} | Qty: ${i.quantity} ${i.unit || 'Pcs'}) - ₹${(Number(i.quantity) * Number(i.unitPrice)).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
      )
      .join('\n');

    const docTitle =
      documentType === 'QUOTATION'
        ? 'COMMERCIAL QUOTATION'
        : documentType === 'PROFORMA_INVOICE'
        ? 'PROFORMA INVOICE'
        : 'TAX INVOICE';

    return [
      `*HB POLYTECH INDUSTRIES*`,
      `*${docTitle}*`,
      `--------------------------------`,
      `*Quotation Ref:* ${qNum}`,
      `*Enquiry Ref:* ${code}`,
      `*Client:* ${cName}${compName ? ` (${compName})` : ''}`,
      `*Date:* ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`,
      `*Validity:* ${validityDays} Days`,
      '',
      pdfLink ? `📄 *Download / View Official Formatted PDF:*\n${pdfLink}\n` : '',
      `*Itemized Pricing:*\n${itemLines}`,
      '',
      `*Taxable Subtotal:* ₹${subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
      !liveCalculation.isInterState
        ? `*CGST:* ₹${liveCalculation.cgstTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}\n*${liveCalculation.isUnionTerritory ? 'UTGST' : 'SGST'}:* ₹${(liveCalculation.isUnionTerritory ? liveCalculation.utgstTotal : liveCalculation.sgstTotal).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
        : `*IGST:* ₹${liveCalculation.igstTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
      liveCalculation.roundOff !== 0
        ? `*Round Off:* ${liveCalculation.roundOff >= 0 ? `+₹${liveCalculation.roundOff.toFixed(2)}` : `-₹${Math.abs(liveCalculation.roundOff).toFixed(2)}`}`
        : null,
      `*Grand Total:* ₹${grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
      `*(${liveCalculation.amountInWords})*`,
      '',
      `*Bank Details for Payment:*`,
      `AXIS BANK | A/C: 921030005804008 | Branch: RAVET | IFSC: UTIB0003144 | HB POLYTECH INDUSTRIES`,
      '',
      `*Terms & Conditions:*\n${terms}`,
      notes ? `\n*Notes:*\n${notes}` : '',
      `--------------------------------`,
      `*Sales Executive:* ${user?.name || 'HB CRM Team'}${employeePhone ? ` (${employeePhone})` : ''}`,
    ]
      .filter(Boolean)
      .join('\n');
  };

  const handleSubmit = async (sendViaWhatsApp: boolean = false) => {
    if (!loadedEnquiry) {
      setSubmitError('Please enter a valid Enquiry Code and fetch enquiry details first.');
      return;
    }

    const validItems = items.filter((i) => i.description.trim());
    if (validItems.length === 0) {
      setSubmitError('Please add at least one line item with a description.');
      return;
    }

    if (liveCalculation.validationErrors.length > 0) {
      setSubmitError(`Please fix errors: ${liveCalculation.validationErrors.join(', ')}`);
      return;
    }

    setSubmitError(null);
    setIsSubmitting(true);

    try {
      const validUntilDate = new Date();
      validUntilDate.setDate(validUntilDate.getDate() + validityDays);

      const payload: CreateQuotationPayload = {
        enquiryId: loadedEnquiry.id,
        enquiryCode: loadedEnquiry.enquiryCode || undefined,
        items: validItems.map((it) => ({
          ...it,
          quantity: Number(it.quantity) || 0,
          unitPrice: Number(it.unitPrice) || 0,
          taxRate: Number(it.taxRate) || 0,
          unit: it.unit || 'Pcs',
          hsnCode: it.hsnCode || it.hsn || '39172110',
        })),
        subtotal,
        taxAmount: totalTax,
        totalAmount: grandTotal,
        amount: grandTotal,
        documentType,
        placeOfSupplyStateCode,
        placeOfSupplyName,
        customerGstin: loadedEnquiry.customer?.gstNumber || loadedEnquiry.gstNumber || null,
        billingAddress: loadedEnquiry.customer?.location || loadedEnquiry.location || null,
        shippingAddress: loadedEnquiry.customer?.location || loadedEnquiry.location || null,
        applyRoundOff,
        terms,
        notes,
        validUntil: validUntilDate.toISOString(),
        customerName: loadedEnquiry.customer?.name || loadedEnquiry.companyName || '',
        customerPhone: loadedEnquiry.phone || loadedEnquiry.customer?.phone || '',
        companyName: loadedEnquiry.companyName || loadedEnquiry.customer?.companyName || '',
      };

      const created = await api.quotations.create(payload, loadedEnquiry.id);

      if (sendViaWhatsApp) {
        await api.quotations.markWhatsAppSent(created.id);
        const rawPhone = loadedEnquiry.phone || loadedEnquiry.customer?.phone || '';
        const cleanPhone = rawPhone.replace(/[^0-9]/g, '');
        const messageText = buildWhatsAppText(created.quotationNumber || undefined, created.id);
        const encodedText = encodeURIComponent(messageText);

        const waUrl = cleanPhone
          ? `https://wa.me/${cleanPhone}?text=${encodedText}`
          : `https://api.whatsapp.com/send?text=${encodedText}`;

        window.open(waUrl, '_blank', 'noopener,noreferrer');
      }

      onSuccess(created);
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to generate quotation.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-white shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-brand-50 text-brand-600">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Generate Quotation / Invoice</h2>
              <p className="text-xs text-slate-500">
                GST-compliant commercial quotation, proforma invoice, or tax invoice
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-slate-900">
          {submitError && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Section 1: Document Type & Place of Supply */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200/80">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Document Type
              </label>
              <div className="flex rounded-lg border border-slate-300 bg-white p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setDocumentType('QUOTATION')}
                  className={`flex-1 py-1.5 rounded-md transition-all cursor-pointer ${
                    documentType === 'QUOTATION'
                      ? 'bg-brand-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Quotation
                </button>
                <button
                  type="button"
                  onClick={() => setDocumentType('PROFORMA_INVOICE')}
                  className={`flex-1 py-1.5 rounded-md transition-all cursor-pointer ${
                    documentType === 'PROFORMA_INVOICE'
                      ? 'bg-brand-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Proforma
                </button>
                <button
                  type="button"
                  onClick={() => setDocumentType('TAX_INVOICE')}
                  className={`flex-1 py-1.5 rounded-md transition-all cursor-pointer ${
                    documentType === 'TAX_INVOICE'
                      ? 'bg-brand-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Tax Invoice
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Place of Supply (GST Treatment)
              </label>
              <select
                value={placeOfSupplyStateCode}
                onChange={(e) => {
                  const code = e.target.value;
                  setPlaceOfSupplyStateCode(code);
                  const st = INDIAN_STATES.find((s) => s.code === code);
                  if (st) setPlaceOfSupplyName(st.name);
                }}
                className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-brand-500 cursor-pointer"
              >
                {INDIAN_STATES.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.code} - {s.name} {s.code === '27' ? '(Intra-State CGST+SGST)' : '(Inter-State IGST)'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Section 2: Enquiry Reference Code & Auto-Fetch */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
              Enquiry Reference Code *
            </label>
            <div className="flex gap-2.5">
              <div className="relative flex-1">
                <FileText className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="e.g. ENQ-1001"
                  value={enquiryCode}
                  onChange={(e) => setEnquiryCode(e.target.value.toUpperCase())}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void fetchEnquiryDetails(enquiryCode);
                    }
                  }}
                  className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold tracking-wide text-slate-900 uppercase focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                />
              </div>
              <button
                type="button"
                disabled={isFetchingEnquiry || !enquiryCode.trim()}
                onClick={() => void fetchEnquiryDetails(enquiryCode)}
                className="px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold shadow-xs disabled:opacity-50 cursor-pointer flex items-center gap-1.5 transition-colors"
              >
                {isFetchingEnquiry ? (
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Search className="w-3.5 h-3.5" />
                )}
                <span>Auto-Fetch Details</span>
              </button>
            </div>

            {enquiryError && (
              <p className="text-xs text-red-600 flex items-center gap-1.5 font-medium">
                <AlertCircle className="w-3.5 h-3.5" />
                {enquiryError}
              </p>
            )}

            {/* Loaded Enquiry Overview Card */}
            {loadedEnquiry && (
              <div className="mt-3 p-3.5 bg-white rounded-xl border border-brand-200 shadow-2xs space-y-2">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-brand-100 text-brand-800 text-[11px] font-bold">
                      {loadedEnquiry.enquiryCode}
                    </span>
                    <span className="font-bold text-sm text-slate-900">
                      {loadedEnquiry.customer?.name || loadedEnquiry.companyName}
                    </span>
                    {loadedEnquiry.companyName && loadedEnquiry.companyName !== loadedEnquiry.customer?.name && (
                      <span className="text-xs text-slate-500">({loadedEnquiry.companyName})</span>
                    )}
                  </div>
                  <span className="text-[11px] text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200/60 flex items-center gap-1">
                    <Check className="w-3 h-3" /> Lead Linked
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-slate-600 pt-1">
                  <div className="flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span>{loadedEnquiry.phone || 'No phone'}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-slate-400" />
                    <span className="truncate">{loadedEnquiry.location || 'No location set'}</span>
                  </div>
                  {loadedEnquiry.gstNumber && (
                    <div className="flex items-center gap-1.5 text-slate-700 font-medium">
                      <span className="text-[10px] bg-slate-100 px-1 py-0.5 rounded font-mono">GST</span>
                      <span>{loadedEnquiry.gstNumber}</span>
                    </div>
                  )}
                </div>

                {loadedEnquiry.product && (
                  <div className="text-xs text-slate-500 pt-1">
                    <span className="font-semibold text-slate-700">Requirement:</span> {loadedEnquiry.product}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Section 3: Line Items Builder */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
                Quotation Line Items *
              </label>
              <button
                type="button"
                onClick={handleAddItem}
                className="text-xs text-brand-600 hover:text-brand-700 font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Another Item
              </button>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[10px]">
                    <th className="py-2.5 px-3">Item Description *</th>
                    <th className="py-2.5 px-2 w-24">HSN / SAC</th>
                    <th className="py-2.5 px-2 w-16">Qty</th>
                    <th className="py-2.5 px-2 w-16">Unit</th>
                    <th className="py-2.5 px-3 w-28">Unit Price (₹)</th>
                    <th className="py-2.5 px-2 w-24">GST Rate</th>
                    <th className="py-2.5 px-3 w-28 text-right">Amount (₹)</th>
                    <th className="py-2.5 px-2 w-10 text-center"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item, idx) => {
                    const lineTotal = (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
                    return (
                      <tr key={idx} className="hover:bg-slate-50/60">
                        <td className="p-2 relative">
                          <div className="relative">
                            <input
                              type="text"
                              required
                              placeholder="Type to search 2,600+ items (e.g. KOHLER, SIKA, DR. FIXIT)..."
                              value={item.description}
                              onChange={(e) => handleDescriptionChange(idx, e.target.value)}
                              onFocus={() => {
                                if (item.description.trim().length >= 2) {
                                  handleDescriptionChange(idx, item.description);
                                }
                              }}
                              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-brand-500"
                            />
                            {isSearchingProducts && activeSearchIndex === idx && (
                              <div className="absolute right-2 top-2">
                                <Loader2 className="w-3.5 h-3.5 text-slate-400 animate-spin" />
                              </div>
                            )}
                          </div>

                          {activeSearchIndex === idx && searchResults.length > 0 && (
                            <div className="absolute left-2 right-2 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-xl z-50 max-h-56 overflow-y-auto divide-y divide-slate-100">
                              <div className="p-1.5 bg-slate-50 text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between">
                                <span>Catalog Matches ({searchResults.length})</span>
                                <button
                                  type="button"
                                  onClick={() => setActiveSearchIndex(null)}
                                  className="text-slate-400 hover:text-slate-600"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                              {searchResults.map((p) => (
                                <button
                                  key={p.id}
                                  type="button"
                                  onClick={() => selectProduct(p, idx)}
                                  className="w-full p-2 text-left hover:bg-brand-50/70 transition-colors cursor-pointer flex items-center justify-between gap-2"
                                >
                                  <div>
                                    <div className="font-semibold text-slate-900 text-xs flex items-center gap-1.5">
                                      <span className="font-mono text-[10px] font-bold px-1 py-0.5 rounded bg-slate-100 text-slate-700">
                                        {p.code}
                                      </span>
                                      <span>{p.name}</span>
                                    </div>
                                    <div className="text-[10px] text-slate-400 mt-0.5">
                                      {p.brand && <span className="font-medium text-brand-600 mr-1.5">{p.brand}</span>}
                                      {p.category && <span>{p.category} • </span>}
                                      <span>Unit: {p.unit || 'Pcs'}</span>
                                    </div>
                                  </div>
                                  <div className="text-right shrink-0">
                                    <div className="font-mono font-bold text-xs text-slate-900">
                                      ₹{Number(p.unitPrice).toLocaleString('en-IN')}
                                    </div>
                                    <div className="text-[10px] text-slate-400 font-mono">GST {p.taxRate}%</div>
                                  </div>
                                </button>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            placeholder="39172110"
                            value={item.hsnCode || item.hsn || ''}
                            onChange={(e) => {
                              handleItemChange(idx, 'hsn', e.target.value);
                              handleItemChange(idx, 'hsnCode', e.target.value);
                            }}
                            className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-center focus:outline-none focus:ring-1 focus:ring-brand-500 font-mono"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={item.quantity}
                            onChange={(e) => handleItemChange(idx, 'quantity', e.target.value)}
                            className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-center focus:outline-none focus:ring-1 focus:ring-brand-500"
                          />
                        </td>
                        <td className="p-2">
                          <select
                            value={item.unit || 'Pcs'}
                            onChange={(e) => handleItemChange(idx, 'unit', e.target.value)}
                            className="w-full px-1.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-brand-500"
                          >
                            {STANDARD_UNITS.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.unitPrice}
                            onChange={(e) => handleItemChange(idx, 'unitPrice', e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-right focus:outline-none focus:ring-1 focus:ring-brand-500 font-mono"
                          />
                        </td>
                        <td className="p-2">
                          <select
                            value={item.taxRate}
                            onChange={(e) => handleItemChange(idx, 'taxRate', Number(e.target.value))}
                            className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-brand-500 cursor-pointer"
                          >
                            {GST_RATES.map((rate) => (
                              <option key={rate} value={rate}>
                                {rate}% GST
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="p-2 text-right font-mono font-medium text-slate-800">
                          ₹{lineTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="p-2 text-center">
                          {items.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(idx)}
                              className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                              title="Delete Item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {/* HSN & Compliance Notices */}
              {liveCalculation.validationWarnings.length > 0 && (
                <div className="p-2.5 bg-amber-50 border-t border-amber-200 text-amber-900 text-xs space-y-1">
                  <div className="font-semibold flex items-center gap-1.5 text-amber-800">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>Compliance & Classification Notices:</span>
                  </div>
                  <ul className="list-disc list-inside text-[11px] space-y-0.5">
                    {liveCalculation.validationWarnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Totals Summary Footer */}
              <div className="bg-slate-50/80 p-4 border-t border-slate-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div className="text-xs text-slate-500 space-y-1">
                  <div>
                    Total items: <span className="font-semibold text-slate-700">{items.length}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="createModalRoundOff"
                      checked={applyRoundOff}
                      onChange={(e) => setApplyRoundOff(e.target.checked)}
                      className="rounded text-brand-600 border-slate-300"
                    />
                    <label htmlFor="createModalRoundOff" className="text-slate-700 font-medium cursor-pointer">
                      Round Off to nearest Rupee
                    </label>
                  </div>
                </div>

                <div className="space-y-1 text-right w-full sm:w-auto text-xs">
                  <div className="flex justify-between sm:justify-end gap-6 text-slate-600">
                    <span>Taxable Subtotal:</span>
                    <span className="font-mono font-semibold">
                      ₹{subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>

                  {!liveCalculation.isInterState ? (
                    <>
                      <div className="flex justify-between sm:justify-end gap-6 text-slate-600">
                        <span>CGST:</span>
                        <span className="font-mono font-semibold">
                          ₹{liveCalculation.cgstTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div className="flex justify-between sm:justify-end gap-6 text-slate-600">
                        <span>{liveCalculation.isUnionTerritory ? 'UTGST:' : 'SGST:'}</span>
                        <span className="font-mono font-semibold">
                          ₹{(liveCalculation.isUnionTerritory ? liveCalculation.utgstTotal : liveCalculation.sgstTotal).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="flex justify-between sm:justify-end gap-6 text-slate-600">
                      <span>IGST:</span>
                      <span className="font-mono font-semibold">
                        ₹{liveCalculation.igstTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  )}

                  {liveCalculation.roundOff !== 0 && (
                    <div className="flex justify-between sm:justify-end gap-6 text-slate-600">
                      <span>Round Off:</span>
                      <span className="font-mono">
                        {liveCalculation.roundOff >= 0 ? `+₹${liveCalculation.roundOff.toFixed(2)}` : `-₹${Math.abs(liveCalculation.roundOff).toFixed(2)}`}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between sm:justify-end gap-6 text-sm font-bold text-slate-900 border-t border-slate-200 pt-1.5">
                    <span>Grand Total:</span>
                    <span className="font-mono text-emerald-700 text-base">
                      ₹{grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Section 4: Terms, Validity & Executive Attribution */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                Validity Period
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <select
                  value={validityDays}
                  onChange={(e) => setValidityDays(Number(e.target.value))}
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-brand-500 cursor-pointer"
                >
                  <option value={7}>Valid for 7 Days</option>
                  <option value={10}>Valid for 10 Days</option>
                  <option value={15}>Valid for 15 Days (Standard)</option>
                  <option value={30}>Valid for 30 Days</option>
                  <option value={60}>Valid for 60 Days</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                Executive WhatsApp Contact Number
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="+91 98765 43210"
                  value={employeePhone}
                  onChange={(e) => setEmployeePhone(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-brand-500"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                Terms & Conditions
              </label>
              <textarea
                rows={3}
                value={terms}
                onChange={(e) => setTerms(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-brand-500"
              />
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <button
              type="button"
              disabled={isSubmitting || !loadedEnquiry || liveCalculation.validationErrors.length > 0}
              onClick={() => void handleSubmit(false)}
              className="flex-1 sm:flex-none px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
            >
              Save Document
            </button>

            <button
              type="button"
              disabled={isSubmitting || !loadedEnquiry || liveCalculation.validationErrors.length > 0}
              onClick={() => void handleSubmit(true)}
              className="flex-1 sm:flex-none px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-all disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
            >
              {isSubmitting ? (
                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <MessageSquare className="w-3.5 h-3.5" />
              )}
              <span>⚡ Generate & Send via WhatsApp</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CreateQuotationModal;
