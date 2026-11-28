import React, { useEffect, useState, useRef } from 'react';
import { useParams } from 'react-router-dom';
import {
  Download,
  Printer,
  Phone,
  Building2,
  AlertCircle,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { Quotation, QuotationLineItem } from '../types/api.types';
import { api } from '../services/api';
import { downloadQuotationPdf } from '../utils/pdfGenerator';
import {
  QuotationDocumentSheet,
  DocumentType,
} from '../components/QuotationDocumentSheet';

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

export const PublicQuotationPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [quotation, setQuotation] = useState<Quotation | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!id) {
      setError('Quotation identifier is missing.');
      setLoading(false);
      return;
    }

    const fetchQuote = async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await api.quotations.getPublicById(id);
        setQuotation(data);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Quotation not found or expired.');
      } finally {
        setLoading(false);
      }
    };

    void fetchQuote();
  }, [id]);

  const handleDownloadPdf = async () => {
    if (!sheetRef.current || !quotation) return;
    try {
      setIsDownloading(true);
      const safeNum = (quotation.quotationNumber || 'HBPI').replace(/[^a-zA-Z0-9_-]/g, '_');
      const filename = `HB_Polytech_Quotation_${safeNum}.pdf`;
      await downloadQuotationPdf(sheetRef.current, filename);
    } catch (err) {
      console.error('Failed to generate PDF:', err);
      window.print();
    } finally {
      setIsDownloading(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100 flex flex-col items-center justify-center p-4">
        <div className="bg-white p-8 rounded-2xl shadow-xl flex flex-col items-center gap-4 text-center max-w-sm">
          <div className="w-12 h-12 rounded-full bg-brand-50 flex items-center justify-center text-brand-600">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
          <div>
            <h3 className="font-bold text-slate-800 text-base">Loading Official Quotation</h3>
            <p className="text-xs text-slate-500 mt-1">Preparing verified document from HB Polytech Industries...</p>
          </div>
        </div>
      </div>
    );
  }

  if (error || !quotation) {
    return (
      <div className="min-h-screen bg-slate-100 flex flex-col items-center justify-center p-4">
        <div className="bg-white p-8 rounded-2xl shadow-xl flex flex-col items-center gap-4 text-center max-w-md">
          <div className="w-12 h-12 rounded-full bg-rose-50 flex items-center justify-center text-rose-600">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-bold text-slate-800 text-lg">Quotation Not Available</h3>
            <p className="text-sm text-slate-500 mt-1">{error || 'This quotation could not be loaded.'}</p>
          </div>
          <div className="text-xs text-slate-500 pt-2 border-t border-slate-100 w-full">
            If you need assistance, please contact HB Polytech Industries at{' '}
            <a href="tel:8956117811" className="font-semibold text-brand-600 underline">
              8956117811
            </a>
          </div>
        </div>
      </div>
    );
  }

  // Parse items & metadata safely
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

  const documentType = ((savedMetadata.documentType as DocumentType) || 'QUOTATION') as DocumentType;
  const invoiceNo = quotation.quotationNumber || 'HBPI/0634/26-27';
  const invoiceDate = formatDateDDMMYYYY(quotation.createdAt);
  const validUntilDate = quotation.validUntil ? formatDateDDMMYYYY(quotation.validUntil) : undefined;
  const refNo = quotation.enquiry?.enquiryCode ? `REF BY ${quotation.enquiry.enquiryCode}` : 'REF BY ASHOK SIR';
  const customerName = quotation.companyName || quotation.customerName || quotation.enquiry?.customer?.name || 'VALUED CUSTOMER';
  const destination = quotation.enquiry?.customer?.location || quotation.enquiry?.companyName || 'PUNE';
  const billingAddress = quotation.enquiry?.customer?.location
    ? `${quotation.enquiry.customer.location}, Pune, Maharashtra, 412115`
    : 'Plot No. 403, Phase 2, Mulshi Pune, Maharashtra, 412115';
  const customerGstin = quotation.enquiry?.customer?.gstNumber || '27DARPD4486D1ZG';
  const customerPhone = quotation.customerPhone || quotation.enquiry?.phone || '';
  const customerEmail = quotation.enquiry?.email || '';
  const customerStateCode = (savedMetadata.placeOfSupplyStateCode as string) || (customerGstin ? customerGstin.substring(0, 2) : '27');
  const placeOfSupply = (savedMetadata.placeOfSupply as string) || 'Maharashtra';
  const salesman = quotation.createdBy?.name?.toUpperCase() || 'RAJSHREE';

  return (
    <div className="min-h-screen bg-slate-200 text-slate-900">
      {/* Print Specific CSS */}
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

      {/* Client Action Header Bar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-300 shadow-xs no-print">
        <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-brand-50 border border-brand-200 flex items-center justify-center">
              <Building2 className="w-5 h-5 text-brand-600" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <span>HB POLYTECH INDUSTRIES</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 inline-flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-emerald-600" /> Verified Quotation
                </span>
              </div>
              <div className="text-xs text-slate-500 font-mono">
                Quote Ref: <span className="font-bold text-slate-800">{invoiceNo}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={isDownloading}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              {isDownloading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>{isDownloading ? 'Generating PDF...' : 'Download Official PDF'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-xl text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print</span>
            </button>

            <a
              href="tel:8956117811"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-slate-600 hover:text-slate-900 rounded-xl text-xs font-medium transition-colors"
            >
              <Phone className="w-3.5 h-3.5 text-brand-600" />
              <span>8956117811</span>
            </a>
          </div>
        </div>
      </header>

      {/* Main Document Display */}
      <main className="p-3 sm:p-8 flex justify-center">
        <QuotationDocumentSheet
          ref={sheetRef}
          documentType={documentType}
          invoiceNo={invoiceNo}
          invoiceDate={invoiceDate}
          validUntilDate={validUntilDate}
          refNo={refNo}
          customerName={customerName}
          destination={destination}
          billingAddress={billingAddress}
          customerGstin={customerGstin}
          customerPhone={customerPhone}
          customerEmail={customerEmail}
          customerStateCode={customerStateCode}
          placeOfSupply={placeOfSupply}
          placeOfSupplyStateCode={customerStateCode}
          salesman={salesman}
          items={rawItems}
          applyRoundOff={savedMetadata.roundOff !== undefined ? Boolean(savedMetadata.roundOff) : true}
        />
      </main>
    </div>
  );
};
