import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileText,
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  Calculator,
  MessageSquare,
  CheckCircle2,
  Clock,
  XCircle,
  AlertTriangle,
  Building2,
  Phone,
  ExternalLink,
  TrendingUp,
  Eye,
  MoreVertical,
  Copy,
  Check,
  Send,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Quotation, QuotationStatus } from '../types/api.types';
import { CreateQuotationModal } from '../components/CreateQuotationModal';
import { ViewQuotationModal } from '../components/ViewQuotationModal';

const STATUS_FILTERS: { label: string; value: QuotationStatus | 'ALL' }[] = [
  { label: 'All Quotations', value: 'ALL' },
  { label: 'Drafts', value: 'CREATED' },
  { label: 'Sent', value: 'SENT' },
  { label: 'Accepted / Won', value: 'ACCEPTED' },
  { label: 'Rejected', value: 'REJECTED' },
  { label: 'Expired', value: 'EXPIRED' },
];

export const QuotationListPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [meta, setMeta] = useState<{ total: number; page: number; limit: number; totalPages: number }>({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
  });

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [selectedStatus, setSelectedStatus] = useState<QuotationStatus | 'ALL'>('ALL');
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Modal State
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [viewingQuote, setViewingQuote] = useState<Quotation | null>(null);

  // Action Dropdown & Expanded Row States
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const [copiedQuoteId, setCopiedQuoteId] = useState<string | null>(null);

  // Close three-dot action dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (openMenuId && !(e.target as HTMLElement).closest('.action-menu-container')) {
        setOpenMenuId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [openMenuId]);

  const handleCopyQuoteLink = (q: Quotation) => {
    const url = `${window.location.origin}/quote/${q.id}`;
    void navigator.clipboard.writeText(url);
    setCopiedQuoteId(q.id);
    setTimeout(() => setCopiedQuoteId(null), 2000);
  };

  // Debounce search
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  const fetchQuotations = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await api.quotations.list({
        page: currentPage,
        limit: 10,
        status: selectedStatus === 'ALL' ? undefined : selectedStatus,
        search: debouncedSearch || undefined,
      });

      setQuotations(res.quotations || []);
      setMeta(res.meta || { total: 0, page: 1, limit: 10, totalPages: 1 });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch quotations.');
    } finally {
      setIsLoading(false);
    }
  }, [currentPage, selectedStatus, debouncedSearch]);

  useEffect(() => {
    void fetchQuotations();
  }, [fetchQuotations]);

  // Direct WhatsApp dispatch from table row
  const handleDirectWhatsApp = async (quote: Quotation) => {
    const rawPhone = quote.customerPhone || quote.enquiry?.phone || '';
    const cleanPhone = rawPhone.replace(/[^0-9]/g, '');

    const totalVal = quote.totalAmount
      ? Number(quote.totalAmount)
      : quote.amount
      ? Number(quote.amount)
      : 0;

    const messageText =
      `*QUOTATION / PROPOSAL - HB CRM*\n` +
      `--------------------------------\n` +
      `*Quotation Ref:* ${quote.quotationNumber || 'QT-N/A'}\n` +
      `*Enquiry Ref:* ${quote.enquiry?.enquiryCode || 'N/A'}\n` +
      `*Client:* ${quote.customerName || 'Valued Customer'}${quote.companyName ? ` (${quote.companyName})` : ''}\n` +
      `*Date:* ${new Date(quote.createdAt).toLocaleDateString('en-IN')}\n\n` +
      `*Total Amount:* ₹${totalVal.toLocaleString('en-IN', { minimumFractionDigits: 2 })} (Incl. GST)\n\n` +
      (quote.terms ? `*Terms:*\n${quote.terms}\n\n` : '') +
      `--------------------------------\n` +
      `*Sales Manager:* ${quote.createdBy?.name || user?.name || 'HB CRM Team'}\n` +
      (quote.createdBy?.phone ? `*Mobile:* ${quote.createdBy.phone}\n` : '') +
      `*HB CRM Solutions*`;

    const encoded = encodeURIComponent(messageText);
    const waUrl = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encoded}`
      : `https://api.whatsapp.com/send?text=${encoded}`;

    window.open(waUrl, '_blank', 'noopener,noreferrer');

    // Mark as sent in backend
    try {
      await api.quotations.markWhatsAppSent(quote.id);
      void fetchQuotations();
    } catch (err) {
      console.error('Failed to mark quote as sent:', err);
    }
  };

  // Status transition handler
  const handleTransitionStatus = async (quoteId: string, nextStatus: QuotationStatus) => {
    const quote = quotations.find((it) => it.id === quoteId);
    if (nextStatus === 'ACCEPTED' && quote?.validUntil && new Date(quote.validUntil) < new Date()) {
      const confirmAccept = window.confirm(
        `This quotation expired on ${new Date(quote.validUntil).toLocaleDateString('en-IN')}.\nWould you like to open it to create a revised quotation instead?`
      );
      if (confirmAccept && quote) {
        setViewingQuote(quote);
        return;
      }
    }

    try {
      await api.quotations.transitionStatus(quoteId, { status: nextStatus });
      void fetchQuotations();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Unable to transition status');
    }
  };

  // Compact status pill helper
  const renderStatusBadge = (status: QuotationStatus) => {
    switch (status) {
      case 'ACCEPTED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
            <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" /> Accepted
          </span>
        );
      case 'SENT':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-700 border border-sky-200 whitespace-nowrap">
            <Clock className="w-3 h-3 text-sky-600 shrink-0" /> Sent
          </span>
        );
      case 'VIEWED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 whitespace-nowrap">
            <Eye className="w-3 h-3 text-indigo-600 shrink-0" /> Viewed
          </span>
        );
      case 'REJECTED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
            <XCircle className="w-3 h-3 text-rose-600 shrink-0" /> Rejected
          </span>
        );
      case 'EXPIRED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200 whitespace-nowrap">
            <AlertTriangle className="w-3 h-3 text-slate-500 shrink-0" /> Expired
          </span>
        );
      case 'REVISED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-purple-50 text-purple-700 border border-purple-200 whitespace-nowrap">
            <Calculator className="w-3 h-3 text-purple-600 shrink-0" /> Revised
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200 whitespace-nowrap">
            <FileText className="w-3 h-3 text-slate-500 shrink-0" /> Draft
          </span>
        );
    }
  };

  // Pipeline metrics
  const totalPipelineValue = quotations.reduce((acc, q) => {
    const val = q.totalAmount ? Number(q.totalAmount) : q.amount ? Number(q.amount) : 0;
    return acc + val;
  }, 0);

  const acceptedCount = quotations.filter((q) => q.status === 'ACCEPTED').length;
  const sentCount = quotations.filter((q) => q.status === 'SENT' || q.status === 'VIEWED').length;

  return (
    <div className="space-y-6">
      {/* Top Banner / Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Quotations & Proposals</h1>
          <p className="text-xs text-slate-500 mt-1">
            Generate itemized proposals by Enquiry Code and dispatch directly to client WhatsApp
          </p>
        </div>

        <button
          onClick={() => setIsCreateModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold shadow-sm transition-all cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Generate Quotation</span>
        </button>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Proposals</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">{meta.total}</p>
          </div>
          <div className="p-3 rounded-xl bg-brand-50 text-brand-600">
            <Calculator className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Value (View)</p>
            <p className="text-2xl font-extrabold text-emerald-700 mt-1 font-mono">
              ₹{totalPipelineValue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-emerald-50 text-emerald-600">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Status Breakdown</p>
            <div className="flex items-center gap-3 mt-1.5 text-xs font-semibold">
              <span className="text-blue-600">{sentCount} Sent</span>
              <span className="text-slate-300">•</span>
              <span className="text-emerald-600">{acceptedCount} Accepted</span>
            </div>
          </div>
          <div className="p-3 rounded-xl bg-blue-50 text-blue-600">
            <MessageSquare className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Search */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by QT code, Enquiry code (e.g. ENQ-1001), customer..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
            />
          </div>

          {/* Status Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.value}
                onClick={() => {
                  setSelectedStatus(f.value);
                  setCurrentPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  selectedStatus === f.value
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-slate-500">
            <div className="w-6 h-6 border-2 border-brand-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
            <p className="text-xs">Loading quotations...</p>
          </div>
        ) : error ? (
          <div className="p-8 text-center text-red-600 space-y-2">
            <AlertTriangle className="w-6 h-6 mx-auto" />
            <p className="text-xs font-semibold">{error}</p>
          </div>
        ) : quotations.length === 0 ? (
          <div className="p-12 text-center text-slate-500 space-y-3">
            <Calculator className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">No quotations found</p>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              Create a quotation by referencing any Enquiry Code to auto-fill pricing and details.
            </p>
            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 text-white rounded-xl text-xs font-semibold hover:bg-brand-700 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Generate First Quotation
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto lg:overflow-x-visible">
            <table className="w-full text-left border-collapse table-fixed text-xs border border-slate-200">
              <thead>
                <tr className="bg-slate-100/90 border-b border-slate-300 text-slate-700 font-bold uppercase tracking-wider text-[10px] divide-x divide-slate-200">
                  <th className="py-2.5 px-3.5 w-[14%]">Quote #</th>
                  <th className="py-2.5 px-3.5 w-[12%]">Enquiry</th>
                  <th className="py-2.5 px-3.5 w-[28%]">Customer & Firm</th>
                  <th className="py-2.5 px-3.5 w-[14%] text-right">Amount</th>
                  <th className="py-2.5 px-3.5 w-[11%]">Status</th>
                  <th className="py-2.5 px-3.5 w-[11%]">Executive</th>
                  <th className="py-2.5 px-3.5 w-[10%] text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60">
                {quotations.map((q, idx) => {
                  const amountNum = q.totalAmount
                    ? Number(q.totalAmount)
                    : q.amount
                    ? Number(q.amount)
                    : 0;
                  const isExpanded = expandedRowId === q.id;

                  return (
                    <React.Fragment key={q.id}>
                      <tr
                        className={`odd:bg-white even:bg-slate-50/70 hover:bg-sky-50/50 transition-colors divide-x divide-slate-200/60 ${
                          isExpanded ? 'bg-sky-50/40' : ''
                        }`}
                      >
                        {/* 1. Quote Number */}
                        <td className="py-2.5 px-3.5 align-middle">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => setExpandedRowId(isExpanded ? null : q.id)}
                              className="p-0.5 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer shrink-0"
                              title={isExpanded ? 'Hide breakdown' : 'Expand full details'}
                            >
                              <ChevronRight
                                className={`w-3.5 h-3.5 transition-transform duration-150 ${
                                  isExpanded ? 'rotate-90 text-brand-600' : ''
                                }`}
                              />
                            </button>
                            <div className="min-w-0 flex-1 truncate">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => setViewingQuote(q)}
                                  className="font-mono text-xs font-bold text-brand-700 hover:text-brand-900 hover:underline block truncate cursor-pointer text-left"
                                  title="Click to view full commercial quotation"
                                >
                                  {q.quotationNumber || 'QT-DRAFT'}
                                </button>
                                {(() => {
                                  const itemsObj =
                                    q.items && typeof q.items === 'object' && !Array.isArray(q.items)
                                      ? (q.items as Record<string, unknown>)
                                      : null;
                                  const dType = itemsObj?.documentType || 'QUOTATION';
                                  if (dType === 'PROFORMA_INVOICE') {
                                    return (
                                      <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-300">
                                        PI
                                      </span>
                                    );
                                  } else if (dType === 'TAX_INVOICE') {
                                    return (
                                      <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-purple-100 text-purple-800 border border-purple-300">
                                        TI
                                      </span>
                                    );
                                  }
                                  return (
                                    <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 border border-slate-200">
                                      QT
                                    </span>
                                  );
                                })()}
                                {(() => {
                                  if (!q.validUntil) return null;
                                  const vDate = new Date(q.validUntil);
                                  const diffDays = Math.ceil(
                                    (vDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)
                                  );
                                  if (diffDays < 0 && q.status !== 'ACCEPTED' && q.status !== 'REJECTED') {
                                    return (
                                      <span className="text-[9px] font-bold px-1 py-0.2 rounded bg-rose-50 text-rose-700 border border-rose-200">
                                        Expired
                                      </span>
                                    );
                                  } else if (diffDays <= 3 && diffDays >= 0 && q.status !== 'ACCEPTED') {
                                    return (
                                      <span className="text-[9px] font-bold px-1 py-0.2 rounded bg-amber-50 text-amber-700 border border-amber-200">
                                        {diffDays}d left
                                      </span>
                                    );
                                  }
                                  return null;
                                })()}
                              </div>
                              <div className="text-[11px] text-slate-400 font-normal mt-0.5 truncate">
                                {new Date(q.createdAt).toLocaleDateString('en-IN', {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                })}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* 2. Enquiry Code */}
                        <td className="py-2.5 px-3.5 align-middle">
                          {q.enquiry?.enquiryCode ? (
                            <button
                              type="button"
                              onClick={() => navigate(`/enquiries/${q.enquiryId}`)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-brand-50 text-brand-700 hover:bg-brand-100 font-semibold text-[11px] transition-colors cursor-pointer truncate max-w-full"
                              title={`View Enquiry ${q.enquiry.enquiryCode}`}
                            >
                              <span className="truncate">{q.enquiry.enquiryCode}</span>
                              <ExternalLink className="w-2.5 h-2.5 text-brand-500 shrink-0" />
                            </button>
                          ) : (
                            <span className="text-slate-400 italic text-[11px]">Direct</span>
                          )}
                        </td>

                        {/* 3. Customer & Firm (Clear 2-line hierarchy) */}
                        <td className="py-2.5 px-3.5 align-middle">
                          <div
                            className="font-bold text-[13px] text-slate-900 truncate"
                            title={q.customerName || q.enquiry?.customer?.name || 'Unnamed Client'}
                          >
                            {q.customerName || q.enquiry?.customer?.name || 'Unnamed Client'}
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5 truncate">
                            {q.companyName && (
                              <span
                                className="flex items-center gap-1 truncate max-w-[150px]"
                                title={q.companyName}
                              >
                                <Building2 className="w-3 h-3 text-slate-400 shrink-0" />
                                <span className="truncate">{q.companyName}</span>
                              </span>
                            )}
                            {q.customerPhone && (
                              <span className="flex items-center gap-1 text-slate-400 shrink-0 font-mono">
                                <Phone className="w-3 h-3 shrink-0" />
                                <span>{q.customerPhone}</span>
                              </span>
                            )}
                            {!q.companyName && !q.customerPhone && (
                              <span className="text-slate-400 italic">No contact details</span>
                            )}
                          </div>
                        </td>

                        {/* 4. Monetary Amount (Right-aligned, tabular numbers, single line) */}
                        <td className="py-2.5 px-3.5 align-middle text-right">
                          <div className="font-mono tabular-nums font-bold text-[13px] text-slate-900 whitespace-nowrap">
                            ₹{amountNum.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </div>
                          {q.taxAmount ? (
                            <div
                              className="text-[10px] text-slate-400 font-normal tabular-nums mt-0.5 whitespace-nowrap"
                              title={`Base: ₹${(amountNum - Number(q.taxAmount)).toLocaleString('en-IN', { minimumFractionDigits: 2 })} | GST: ₹${Number(q.taxAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
                            >
                              Incl. ₹{Number(q.taxAmount).toLocaleString('en-IN', { minimumFractionDigits: 0 })} tax
                            </div>
                          ) : (
                            <div className="text-[10px] text-slate-400 font-normal mt-0.5 whitespace-nowrap">
                              Tax Exempt / 0%
                            </div>
                          )}
                        </td>

                        {/* 5. Status Badge */}
                        <td className="py-2.5 px-3.5 align-middle whitespace-nowrap">
                          {renderStatusBadge(q.status)}
                        </td>

                        {/* 6. Executive */}
                        <td className="py-2.5 px-3.5 align-middle text-slate-600">
                          <div
                            className="font-medium text-xs text-slate-800 truncate"
                            title={q.createdBy?.name || 'Staff'}
                          >
                            {q.createdBy?.name || 'Staff'}
                          </div>
                          {q.createdBy?.phone ? (
                            <div className="text-[10px] text-slate-400 truncate mt-0.5 font-mono">
                              {q.createdBy.phone}
                            </div>
                          ) : (
                            <div className="text-[10px] text-slate-400 truncate mt-0.5">
                              Sales Team
                            </div>
                          )}
                        </td>

                        {/* 7. Actions (Compact WhatsApp icon + View PDF icon + Three-dot dropdown) */}
                        <td className="py-2.5 px-3.5 align-middle text-right">
                          <div className="flex items-center justify-end gap-1">
                            {/* WhatsApp Quick Dispatch */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleDirectWhatsApp(q);
                              }}
                              className="p-1.5 rounded-lg text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer"
                              title="Send Quotation via WhatsApp"
                            >
                              <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                                <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.646 5.474l-.999 3.647 3.842-.82zm10.875-6.811c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/>
                              </svg>
                            </button>

                            {/* View / Print Quotation */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setViewingQuote(q);
                              }}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                              title="View / Print Quotation"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>

                            {/* Three-Dot Action Dropdown */}
                            <div className="relative inline-block text-left action-menu-container">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenMenuId(openMenuId === q.id ? null : q.id);
                                }}
                                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                  openMenuId === q.id
                                    ? 'bg-slate-200 text-slate-900'
                                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                                }`}
                                title="More actions"
                              >
                                <MoreVertical className="w-3.5 h-3.5" />
                              </button>

                              {openMenuId === q.id && (
                                <div
                                  className={`absolute right-0 ${
                                    idx >= quotations.length - 2 && quotations.length > 2
                                      ? 'bottom-full mb-1'
                                      : 'top-full mt-1'
                                  } w-52 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-50 text-left divide-y divide-slate-100`}
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {/* Status-specific actions */}
                                  {(q.status === 'SENT' || q.status === 'VIEWED') && (
                                    <div className="py-1">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setOpenMenuId(null);
                                          void handleTransitionStatus(q.id, 'ACCEPTED');
                                        }}
                                        className="w-full px-3 py-1.5 text-xs text-emerald-700 hover:bg-emerald-50 flex items-center gap-2 font-medium transition-colors cursor-pointer text-left"
                                      >
                                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                        <span>Mark Accepted</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setOpenMenuId(null);
                                          void handleTransitionStatus(q.id, 'REJECTED');
                                        }}
                                        className="w-full px-3 py-1.5 text-xs text-rose-700 hover:bg-rose-50 flex items-center gap-2 font-medium transition-colors cursor-pointer text-left"
                                      >
                                        <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                                        <span>Mark Rejected</span>
                                      </button>
                                    </div>
                                  )}

                                  {q.status === 'CREATED' && (
                                    <div className="py-1">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setOpenMenuId(null);
                                          void handleTransitionStatus(q.id, 'SENT');
                                        }}
                                        className="w-full px-3 py-1.5 text-xs text-sky-700 hover:bg-sky-50 flex items-center gap-2 font-medium transition-colors cursor-pointer text-left"
                                      >
                                        <Send className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                                        <span>Mark as Sent</span>
                                      </button>
                                    </div>
                                  )}

                                  {/* Standard Actions */}
                                  <div className="py-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        setViewingQuote(q);
                                      }}
                                      className="w-full px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2 font-medium transition-colors cursor-pointer text-left"
                                    >
                                      <Eye className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                      <span>View Commercial PDF</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        setViewingQuote(q);
                                      }}
                                      className="w-full px-3 py-1.5 text-xs text-purple-700 hover:bg-purple-50 flex items-center gap-2 font-medium transition-colors cursor-pointer text-left"
                                    >
                                      <Calculator className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                                      <span>Create Revision</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        void handleDirectWhatsApp(q);
                                      }}
                                      className="w-full px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2 font-medium transition-colors cursor-pointer text-left"
                                    >
                                      <MessageSquare className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                      <span>Dispatch on WhatsApp</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        window.open(`/quote/${q.id}`, '_blank');
                                      }}
                                      className="w-full px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2 font-medium transition-colors cursor-pointer text-left"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                      <span>Open Client Portal</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        handleCopyQuoteLink(q);
                                      }}
                                      className="w-full px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2 font-medium transition-colors cursor-pointer text-left"
                                    >
                                      {copiedQuoteId === q.id ? (
                                        <>
                                          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                          <span className="text-emerald-600 font-semibold">Link Copied!</span>
                                        </>
                                      ) : (
                                        <>
                                          <Copy className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                          <span>Copy Client Portal Link</span>
                                        </>
                                      )}
                                    </button>

                                    {q.enquiryId && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setOpenMenuId(null);
                                          navigate(`/enquiries/${q.enquiryId}`);
                                        }}
                                        className="w-full px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2 font-medium transition-colors cursor-pointer text-left"
                                      >
                                        <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                        <span>Go to Enquiry</span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>

                      {/* Expandable Secondary Details Row (For smaller screens or deep inspection) */}
                      {isExpanded && (
                        <tr className="bg-slate-50/90 border-b border-slate-200">
                          <td colSpan={7} className="p-3.5 bg-slate-50/60">
                            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 p-3 bg-white rounded-xl border border-slate-200/80 shadow-2xs">
                              <div>
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                                  Proposal Overview
                                </span>
                                <p className="text-xs font-bold text-brand-700 mt-1 font-mono">
                                  {q.quotationNumber || 'QT-DRAFT'}
                                </p>
                                <p className="text-[11px] text-slate-500 mt-0.5">
                                  Created: {new Date(q.createdAt).toLocaleString('en-IN')}
                                </p>
                                {q.validUntil && (
                                  <p className="text-[11px] text-amber-600 font-medium">
                                    Valid Till: {new Date(q.validUntil).toLocaleDateString('en-IN')}
                                  </p>
                                )}
                              </div>

                              <div>
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                                  Customer & Firm Details
                                </span>
                                <p className="text-xs font-semibold text-slate-800 mt-1">
                                  {q.customerName || 'N/A'}
                                </p>
                                <p className="text-[11px] text-slate-500 font-mono">
                                  {q.customerPhone || 'No Phone Registered'}
                                </p>
                                {q.companyName && (
                                  <p className="text-[11px] text-slate-500 truncate" title={q.companyName}>
                                    {q.companyName}
                                  </p>
                                )}
                              </div>

                              <div>
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                                  Financial Breakdown
                                </span>
                                <p className="text-xs font-bold text-slate-900 mt-1 font-mono">
                                  Total: ₹{amountNum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                </p>
                                {q.taxAmount && (
                                  <p className="text-[11px] text-slate-500 font-mono">
                                    GST Tax: ₹{Number(q.taxAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                  </p>
                                )}
                                <p className="text-[11px] text-slate-500 mt-0.5">
                                  Status: <span className="font-semibold text-slate-800">{q.status}</span>
                                </p>
                              </div>

                              <div className="flex flex-col justify-center gap-1.5 border-t md:border-t-0 md:border-l border-slate-100 md:pl-3">
                                <button
                                  type="button"
                                  onClick={() => setViewingQuote(q)}
                                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-50 hover:bg-brand-100 text-brand-700 font-semibold text-xs border border-brand-200 transition-colors cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>View Quotation PDF</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDirectWhatsApp(q)}
                                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold text-xs border border-emerald-200 transition-colors cursor-pointer"
                                >
                                  <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>Dispatch on WhatsApp</span>
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {meta.totalPages > 1 && (
          <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <div>
              Showing <span className="font-semibold text-slate-900">{quotations.length}</span> of{' '}
              <span className="font-semibold text-slate-900">{meta.total}</span> quotations
            </div>
            <div className="flex items-center gap-2">
              <button
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 font-medium">
                Page {meta.page} of {meta.totalPages}
              </span>
              <button
                disabled={currentPage >= meta.totalPages}
                onClick={() => setCurrentPage((p) => Math.min(meta.totalPages, p + 1))}
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create Quotation Modal */}
      <CreateQuotationModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSuccess={() => {
          void fetchQuotations();
        }}
      />

      {/* View / Print Quotation Modal */}
      <ViewQuotationModal
        quotation={viewingQuote}
        isOpen={Boolean(viewingQuote)}
        onClose={() => setViewingQuote(null)}
        onStatusUpdated={() => void fetchQuotations()}
      />
    </div>
  );
};

export default QuotationListPage;
