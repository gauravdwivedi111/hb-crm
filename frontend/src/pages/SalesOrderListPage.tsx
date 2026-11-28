import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Truck,
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  PackageCheck,
  CheckCircle2,
  Building2,
  Phone,
  Eye,
  DollarSign,
  MapPin,
  FileText,
  ExternalLink,
  ClipboardList,
} from 'lucide-react';
import { api } from '../services/api';
import {
  SalesOrder,
  SalesOrderStatus,
  PaymentStatus,
  SalesOrderMetrics,
  Quotation,
} from '../types/api.types';
import { ViewSalesOrderModal } from '../components/ViewSalesOrderModal';
import { ViewQuotationModal } from '../components/ViewQuotationModal';
import { CreateSalesOrderModal } from '../components/CreateSalesOrderModal';

const STATUS_FILTERS: { label: string; value: SalesOrderStatus | 'ALL' }[] = [
  { label: 'All Orders', value: 'ALL' },
  { label: 'Confirmed', value: 'CONFIRMED' },
  { label: 'In Packing', value: 'IN_PACKING' },
  { label: 'Dispatched', value: 'DISPATCHED' },
  { label: 'Delivered', value: 'DELIVERED' },
  { label: 'Cancelled', value: 'CANCELLED' },
];

export const SalesOrderListPage: React.FC = () => {
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [metrics, setMetrics] = useState<SalesOrderMetrics | null>(null);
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
  const [selectedStatus, setSelectedStatus] = useState<SalesOrderStatus | 'ALL'>('ALL');
  const [selectedPaymentStatus, setSelectedPaymentStatus] = useState<PaymentStatus | 'ALL'>('ALL');
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Modals
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [viewingOrder, setViewingOrder] = useState<SalesOrder | null>(null);
  const [viewingQuotation, setViewingQuotation] = useState<Quotation | null>(null);
  const [isOpeningQuotation, setIsOpeningQuotation] = useState<boolean>(false);

  const handleOpenQuotation = async (quotationId: string) => {
    try {
      setIsOpeningQuotation(true);
      const q = await api.quotations.getById(quotationId);
      setViewingQuotation(q);
    } catch {
      window.open(`/quote/${quotationId}`, '_blank');
    } finally {
      setIsOpeningQuotation(false);
    }
  };

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setCurrentPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchOrders = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const res = await api.salesOrders.list({
        page: currentPage,
        limit: 10,
        status: selectedStatus === 'ALL' ? undefined : selectedStatus,
        paymentStatus: selectedPaymentStatus === 'ALL' ? undefined : selectedPaymentStatus,
        search: debouncedSearch.trim() || undefined,
      });

      const ordersList = Array.isArray(res)
        ? res
        : Array.isArray(res?.data)
        ? res.data
        : [];
      const paginationMeta = res?.pagination || {
        total: ordersList.length,
        page: currentPage,
        limit: 10,
        totalPages: Math.max(1, Math.ceil(ordersList.length / 10)),
      };
      const orderMetrics = res?.metrics || null;

      setOrders(ordersList);
      setMeta(paginationMeta);
      setMetrics(orderMetrics);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch sales orders';
      setError(msg);
      setOrders([]);
    } finally {
      setIsLoading(false);
    }
  }, [currentPage, selectedStatus, selectedPaymentStatus, debouncedSearch]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const safeOrders = Array.isArray(orders) ? orders : [];

  return (
    <div className="space-y-6">
      {/* Page Title & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Truck className="w-6 h-6 text-brand-600" />
            <span>Sales Orders & Dispatch</span>
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Commercial orders, packaging milestones, transporter LR tracking & dispatches
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsCreateModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-sm font-semibold shadow-xs transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>New Sales Order</span>
        </button>
      </div>

      {/* Top Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-4">
          <div className="p-3 bg-brand-50 text-brand-600 rounded-xl">
            <Truck className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Total Orders</p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">{metrics?.totalOrderCount ?? meta.total}</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-4">
          <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
            <PackageCheck className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">In Packing</p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">
              {metrics?.statusCounts?.['IN_PACKING']?.count ?? 0}
            </p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-4">
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Dispatched</p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">
              {metrics?.statusCounts?.['DISPATCHED']?.count ?? 0}
            </p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-4">
          <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl">
            <DollarSign className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Order Value</p>
            <p className="text-xl font-bold text-slate-900 mt-0.5">
              ₹{(metrics?.grandTotalValue ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
            </p>
          </div>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        {/* Filters Toolbar */}
        <div className="p-4 sm:p-5 border-b border-slate-200 space-y-4">
          {/* Status Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => {
                  setSelectedStatus(f.value);
                  setCurrentPage(1);
                }}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                  selectedStatus === f.value
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Search Bar & Payment filter */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                placeholder="Search by SO number, customer, PO ref, LR number..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full text-xs pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-brand-500 transition-all"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">Payment:</span>
              <select
                value={selectedPaymentStatus}
                onChange={(e) => {
                  setSelectedPaymentStatus(e.target.value as PaymentStatus | 'ALL');
                  setCurrentPage(1);
                }}
                className="text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-brand-500"
              >
                <option value="ALL">All Payments</option>
                <option value="UNPAID">Unpaid</option>
                <option value="ADVANCE_RECEIVED">Advance Received</option>
                <option value="PARTIALLY_PAID">Partially Paid</option>
                <option value="FULLY_PAID">Fully Paid</option>
              </select>
            </div>
          </div>
        </div>

        {/* Orders Table */}
        <div className="overflow-x-auto">
          {isLoading ? (
            <div className="p-12 text-center text-slate-400 text-xs">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-brand-500 border-t-transparent mb-2" />
              <p>Loading sales orders...</p>
            </div>
          ) : error ? (
            <div className="p-12 text-center text-rose-500 text-xs font-semibold">{error}</div>
          ) : safeOrders.length === 0 ? (
            <div className="p-16 text-center">
              <Truck className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <h3 className="text-sm font-bold text-slate-800">No sales orders found</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                No orders match your filter criteria. Convert an accepted quotation or create a new order directly.
              </p>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(true)}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create Sales Order</span>
              </button>
            </div>
          ) : (
            <table className="w-full text-left border-collapse table-fixed text-xs border-t border-slate-200">
              <thead className="bg-slate-100/90 border-b border-slate-300 text-slate-700 font-bold uppercase tracking-wider text-[10px] divide-x divide-slate-200">
                <tr>
                  <th className="py-2.5 px-3 w-[20%]">Order # / PO Ref</th>
                  <th className="py-2.5 px-3 w-[30%]">Customer & Firm</th>
                  <th className="py-2.5 px-3 w-[24%]">Quotation</th>
                  <th className="py-2.5 px-3 w-[16%]">Enquiry</th>
                  <th className="py-2.5 px-3 w-[10%] text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {safeOrders.map((so) => {
                  const linkedQuote = so.quotation || (so.enquiry?.quotations && so.enquiry.quotations[0]) || null;
                  const quoteId = linkedQuote?.id || so.quotationId;
                  const quoteNumber = linkedQuote?.quotationNumber || (quoteId ? 'Quotation' : null);

                  const enquiryId = so.enquiryId || so.enquiry?.id;
                  const enquiryCode = so.enquiry?.enquiryCode || (enquiryId ? `ENQ-${enquiryId.slice(0, 6)}` : null);

                  return (
                    <tr
                      key={so.id}
                      className="odd:bg-white even:bg-slate-50/70 hover:bg-sky-50/50 transition-colors divide-x divide-slate-200/60"
                    >
                      <td className="py-2.5 px-3 align-middle">
                        <div className="font-mono font-bold text-slate-900 text-xs">
                          {so.orderNumber || 'SO'}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {new Date(so.createdAt).toLocaleDateString('en-GB')}
                        </div>
                        {so.customerPoNumber && (
                          <div
                            className="text-[10px] font-mono text-sky-700 font-semibold truncate mt-0.5"
                            title={`PO: ${so.customerPoNumber}`}
                          >
                            PO: {so.customerPoNumber}
                          </div>
                        )}
                      </td>

                      <td className="py-2.5 px-3 align-middle">
                        <div
                          className="font-semibold text-slate-900 text-xs flex items-center gap-1.5 truncate"
                          title={so.companyName || so.customerName || 'N/A'}
                        >
                          <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{so.companyName || so.customerName || 'N/A'}</span>
                        </div>
                        {so.customerPhone && (
                          <div className="text-[10px] text-slate-500 flex items-center gap-1 mt-0.5">
                            <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>{so.customerPhone}</span>
                          </div>
                        )}
                        {so.billingAddress && (
                          <div
                            className="text-[10px] text-slate-400 truncate flex items-center gap-1 mt-0.5"
                            title={so.billingAddress}
                          >
                            <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="truncate">{so.billingAddress}</span>
                          </div>
                        )}
                      </td>

                      <td className="py-2.5 px-3 align-middle">
                        {quoteId ? (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => handleOpenQuotation(quoteId)}
                              disabled={isOpeningQuotation}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-sky-50 hover:bg-sky-100 text-sky-700 font-bold rounded-lg border border-sky-200 transition-colors cursor-pointer text-xs group"
                              title="View Quotation details and PDF"
                            >
                              <FileText className="w-3.5 h-3.5 text-sky-600 group-hover:scale-110 transition-transform" />
                              <span className="font-mono">{quoteNumber}</span>
                            </button>
                            <a
                              href={`/quote/${quoteId}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1 text-slate-400 hover:text-sky-600 rounded hover:bg-slate-100 transition-colors"
                              title="Open public quotation portal in new tab"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">No Quotation</span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 align-middle">
                        {enquiryId ? (
                          <Link
                            to={`/enquiries/${enquiryId}`}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold rounded-lg border border-indigo-200 transition-colors cursor-pointer text-xs group"
                            title="Go to Enquiry details"
                          >
                            <ClipboardList className="w-3.5 h-3.5 text-indigo-600 group-hover:scale-110 transition-transform" />
                            <span className="font-mono">{enquiryCode}</span>
                            <ExternalLink className="w-3 h-3 text-indigo-400 group-hover:text-indigo-600" />
                          </Link>
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">Direct / No Enquiry</span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 align-middle text-right">
                        <button
                          type="button"
                          onClick={() => setViewingOrder(so)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-sky-50 hover:bg-sky-100 text-sky-700 font-bold rounded-lg border border-sky-200 transition-colors cursor-pointer text-[11px]"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination Footer */}
        {meta.totalPages > 1 && (
          <div className="p-4 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500 bg-slate-50/50">
            <div>
              Showing page <strong className="text-slate-800">{meta.page}</strong> of{' '}
              <strong className="text-slate-800">{meta.totalPages}</strong> ({meta.total} orders)
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="p-1.5 border border-slate-200 rounded-lg hover:bg-white disabled:opacity-40 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={currentPage >= meta.totalPages}
                onClick={() => setCurrentPage((p) => Math.min(meta.totalPages, p + 1))}
                className="p-1.5 border border-slate-200 rounded-lg hover:bg-white disabled:opacity-40 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* View & Dispatch Modal */}
      <ViewSalesOrderModal
        order={viewingOrder}
        isOpen={Boolean(viewingOrder)}
        onClose={() => setViewingOrder(null)}
        onOrderUpdated={() => {
          fetchOrders();
          if (viewingOrder) {
            api.salesOrders.getById(viewingOrder.id).then(setViewingOrder).catch(() => null);
          }
        }}
      />

      {/* View Quotation Modal */}
      <ViewQuotationModal
        quotation={viewingQuotation}
        isOpen={Boolean(viewingQuotation)}
        onClose={() => setViewingQuotation(null)}
        onStatusUpdated={() => {
          fetchOrders();
        }}
      />

      {/* Create Sales Order Modal */}
      <CreateSalesOrderModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onOrderCreated={(newOrder) => {
          fetchOrders();
          setViewingOrder(newOrder);
        }}
      />
    </div>
  );
};

export default SalesOrderListPage;

