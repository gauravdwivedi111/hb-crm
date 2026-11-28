import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Printer,
  MessageSquare,
  Truck,
  PackageCheck,
  CheckCircle2,
  AlertCircle,
  Clock,
  Building2,
  Phone,
  MapPin,
  Calendar,
  FileText,
  DollarSign,
  Loader2,
  Check,
  ExternalLink,
  ClipboardList,
} from 'lucide-react';
import {
  SalesOrder,
  SalesOrderStatus,
  PaymentStatus,
  SalesOrderLineItem,
  Quotation,
} from '../types/api.types';
import { api } from '../services/api';
import { numberToWordsINR } from '../utils/numberToWords';
import { ViewQuotationModal } from './ViewQuotationModal';

interface ViewSalesOrderModalProps {
  order: SalesOrder | null;
  isOpen: boolean;
  onClose: () => void;
  onOrderUpdated?: () => void;
}

export const ViewSalesOrderModal: React.FC<ViewSalesOrderModalProps> = ({
  order,
  isOpen,
  onClose,
  onOrderUpdated,
}) => {
  if (!isOpen || !order) return null;

  return (
    <ViewSalesOrderModalContent
      order={order}
      onClose={onClose}
      onOrderUpdated={onOrderUpdated}
    />
  );
};

interface ViewSalesOrderModalContentProps {
  order: SalesOrder;
  onClose: () => void;
  onOrderUpdated?: () => void;
}

const ViewSalesOrderModalContent: React.FC<ViewSalesOrderModalContentProps> = ({
  order,
  onClose,
  onOrderUpdated,
}) => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'details' | 'dispatch' | 'payment'>('details');
  const [viewingQuotation, setViewingQuotation] = useState<Quotation | null>(null);
  const [isOpeningQuotation, setIsOpeningQuotation] = useState(false);

  const linkedQuote = order.quotation || (order.enquiry?.quotations && order.enquiry.quotations[0]) || null;
  const quoteId = linkedQuote?.id || order.quotationId;
  const quoteNumber = linkedQuote?.quotationNumber || (quoteId ? 'Quotation' : null);

  const enquiryId = order.enquiryId || order.enquiry?.id;
  const enquiryCode = order.enquiry?.enquiryCode || (enquiryId ? `ENQ-${enquiryId.slice(0, 6)}` : null);

  const handleOpenQuotation = async (qId: string) => {
    try {
      setIsOpeningQuotation(true);
      const q = await api.quotations.getById(qId);
      setViewingQuotation(q);
    } catch {
      window.open(`/quote/${qId}`, '_blank');
    } finally {
      setIsOpeningQuotation(false);
    }
  };

  // Dispatch Logistics State
  const [transporterName, setTransporterName] = useState(order.transporterName || '');
  const [lrNumber, setLrNumber] = useState(order.lrNumber || '');
  const [vehicleNumber, setVehicleNumber] = useState(order.vehicleNumber || '');
  const [ewayBillNumber, setEwayBillNumber] = useState(order.ewayBillNumber || '');
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState(
    order.expectedDeliveryDate ? order.expectedDeliveryDate.split('T')[0] : ''
  );
  const [isUpdatingDispatch, setIsUpdatingDispatch] = useState(false);
  const [dispatchSuccess, setDispatchSuccess] = useState(false);

  // Status Workflow State
  const [status, setStatus] = useState<SalesOrderStatus>(order.status);
  const [statusNotes, setStatusNotes] = useState('');
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [statusSuccess, setStatusSuccess] = useState(false);

  // Payment State
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(order.paymentStatus);
  const [advanceAmount, setAdvanceAmount] = useState(order.advanceAmount ? String(order.advanceAmount) : '0');
  const [paymentTerms, setPaymentTerms] = useState(order.paymentTerms || '');
  const [paymentReference, setPaymentReference] = useState(order.paymentReference || '');
  const [isUpdatingPayment, setIsUpdatingPayment] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);

  // Parse items
  let lineItems: SalesOrderLineItem[] = [];
  if (order.items) {
    try {
      lineItems = Array.isArray(order.items) ? order.items : [];
    } catch {
      lineItems = [];
    }
  }

  const subtotal = Number(order.subtotal || 0);
  const taxAmount = Number(order.taxAmount || 0);
  const totalAmount = Number(order.totalAmount || 0);
  const advance = Number(order.advanceAmount || 0);
  const balance = Number(order.balanceAmount != null ? order.balanceAmount : Math.max(0, totalAmount - advance));

  const handleSaveDispatch = async (markDispatched = false) => {
    try {
      setIsUpdatingDispatch(true);
      setDispatchSuccess(false);
      await api.salesOrders.updateDispatch(order.id, {
        transporterName: transporterName.trim() || null,
        lrNumber: lrNumber.trim() || null,
        vehicleNumber: vehicleNumber.trim() || null,
        ewayBillNumber: ewayBillNumber.trim() || null,
        expectedDeliveryDate: expectedDeliveryDate || null,
        markDispatched,
      });
      setDispatchSuccess(true);
      if (markDispatched) {
        setStatus('DISPATCHED');
      }
      if (onOrderUpdated) onOrderUpdated();
      setTimeout(() => setDispatchSuccess(false), 3000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update dispatch details';
      alert(`Error updating dispatch: ${msg}`);
    } finally {
      setIsUpdatingDispatch(false);
    }
  };

  const handleSaveStatus = async () => {
    try {
      setIsUpdatingStatus(true);
      setStatusSuccess(false);
      await api.salesOrders.updateStatus(order.id, {
        status,
        notes: statusNotes.trim() || null,
      });
      setStatusSuccess(true);
      setStatusNotes('');
      if (onOrderUpdated) onOrderUpdated();
      setTimeout(() => setStatusSuccess(false), 3000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update status';
      alert(`Error updating status: ${msg}`);
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleSavePayment = async () => {
    try {
      setIsUpdatingPayment(true);
      setPaymentSuccess(false);
      await api.salesOrders.updatePayment(order.id, {
        paymentStatus,
        advanceAmount: Number(advanceAmount) || 0,
        paymentTerms: paymentTerms.trim() || null,
        paymentReference: paymentReference.trim() || null,
      });
      setPaymentSuccess(true);
      if (onOrderUpdated) onOrderUpdated();
      setTimeout(() => setPaymentSuccess(false), 3000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update payment';
      alert(`Error updating payment: ${msg}`);
    } finally {
      setIsUpdatingPayment(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleWhatsAppShare = () => {
    const phone = order.customerPhone || order.customer?.phone || '';
    const cleanPhone = phone.replace(/[^0-9]/g, '');
    const targetPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;

    const message = `*SALES ORDER & DISPATCH UPDATE - HB POLYTECH INDUSTRIES*\n\n` +
      `Dear ${order.customerName || 'Valued Customer'},\n` +
      `Your Order *${order.orderNumber || 'SO'}* has been processed.\n\n` +
      `📦 *Order Details:*\n` +
      `• Status: *${order.status}*\n` +
      `• Total Amount: ₹${totalAmount.toLocaleString('en-IN')}\n` +
      `• Advance Paid: ₹${advance.toLocaleString('en-IN')}\n` +
      `• Balance Amount: ₹${balance.toLocaleString('en-IN')}\n\n` +
      (transporterName ? `🚚 *Dispatch Logistics:*\n• Transporter: *${transporterName}*\n` : '') +
      (lrNumber ? `• LR / Bilty No.: *${lrNumber}*\n` : '') +
      (vehicleNumber ? `• Vehicle No.: *${vehicleNumber}*\n` : '') +
      (ewayBillNumber ? `• E-Way Bill: *${ewayBillNumber}*\n` : '') +
      `\nFor any queries regarding delivery, please feel free to reach out.\n` +
      `*HB Polytech Industries | Customer Care: +91 99222 48387*`;

    const encoded = encodeURIComponent(message);
    window.open(`https://wa.me/${targetPhone}?text=${encoded}`, '_blank');
  };

  const renderStatusBadge = (s: SalesOrderStatus) => {
    switch (s) {
      case 'CONFIRMED':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-800 border border-blue-300">
            <CheckCircle2 className="w-3.5 h-3.5" /> Confirmed
          </span>
        );
      case 'IN_PACKING':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
            <PackageCheck className="w-3.5 h-3.5" /> In Packing
          </span>
        );
      case 'PARTIALLY_DISPATCHED':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-purple-100 text-purple-800 border border-purple-300">
            <Truck className="w-3.5 h-3.5" /> Partially Dispatched
          </span>
        );
      case 'DISPATCHED':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
            <Truck className="w-3.5 h-3.5" /> Dispatched
          </span>
        );
      case 'DELIVERED':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-sky-100 text-sky-800 border border-sky-300">
            <Check className="w-3.5 h-3.5" /> Delivered
          </span>
        );
      case 'CANCELLED':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-300">
            <AlertCircle className="w-3.5 h-3.5" /> Cancelled
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-800 border border-slate-300">
            <Clock className="w-3.5 h-3.5" /> Draft
          </span>
        );
    }
  };

  const renderPaymentBadge = (p: PaymentStatus) => {
    switch (p) {
      case 'FULLY_PAID':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-300">
            Fully Paid
          </span>
        );
      case 'ADVANCE_RECEIVED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-300">
            Advance Received
          </span>
        );
      case 'PARTIALLY_PAID':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-50 text-purple-700 border border-purple-300">
            Partially Paid
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-300">
            Unpaid
          </span>
        );
    }
  };

  return (
    <>
      {/* Print Specific CSS for Order Confirmation Sheet */}
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 8mm;
          }
          body * {
            visibility: hidden;
          }
          #sales-order-printable-slip, #sales-order-printable-slip * {
            visibility: visible;
          }
          #sales-order-printable-slip {
            position: absolute;
            left: 0;
            top: 0;
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            border: none !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
        <div className="bg-slate-100 rounded-2xl shadow-2xl border border-slate-300 max-w-4xl w-full my-6 overflow-hidden flex flex-col max-h-[95vh]">
          {/* Header Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 bg-white no-print shrink-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="font-mono text-lg font-extrabold text-slate-900">
                {order.orderNumber || 'SO'}
              </span>
              {renderStatusBadge(order.status)}
              {renderPaymentBadge(order.paymentStatus)}

              {/* Quick links to Quotation and Enquiry */}
              {quoteId && (
                <button
                  type="button"
                  onClick={() => handleOpenQuotation(quoteId)}
                  disabled={isOpeningQuotation}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
                  title="Open Linked Quotation"
                >
                  <FileText className="w-3.5 h-3.5 text-sky-600" />
                  <span className="font-mono font-bold">{quoteNumber}</span>
                  <ExternalLink className="w-3 h-3 text-sky-500" />
                </button>
              )}

              {enquiryId && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate(`/enquiries/${enquiryId}`);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
                  title="Go to Linked Enquiry"
                >
                  <ClipboardList className="w-3.5 h-3.5 text-indigo-600" />
                  <span className="font-mono font-bold">{enquiryCode}</span>
                  <ExternalLink className="w-3 h-3 text-indigo-500" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleWhatsAppShare}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                title="Send Order & Dispatch update to customer on WhatsApp"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>WhatsApp Update</span>
              </button>

              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-slate-600" />
                <span>Print Slip</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-200 transition-colors cursor-pointer ml-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Tab Navigation */}
          <div className="flex border-b border-slate-200 bg-slate-50 px-6 gap-2 no-print shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('details')}
              className={`py-3 px-4 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'details'
                  ? 'border-brand-600 text-brand-700 bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Order Details & Items</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('dispatch')}
              className={`py-3 px-4 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'dispatch'
                  ? 'border-brand-600 text-brand-700 bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              <Truck className="w-3.5 h-3.5" />
              <span>Dispatch Logistics</span>
              {order.lrNumber && (
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('payment')}
              className={`py-3 px-4 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'payment'
                  ? 'border-brand-600 text-brand-700 bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              <DollarSign className="w-3.5 h-3.5" />
              <span>Commercial & Status</span>
            </button>
          </div>

          {/* Modal Scrollable Body */}
          <div className="overflow-y-auto p-6 space-y-6 flex-1">
            {activeTab === 'details' && (
              <div className="space-y-6">
                {/* Info Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-400 uppercase tracking-wider">
                      <Building2 className="w-3.5 h-3.5 text-brand-600" />
                      <span>Customer & Billing</span>
                    </div>
                    <div className="text-sm font-bold text-slate-900">
                      {order.companyName || order.customerName || 'N/A'}
                    </div>
                    {order.customerName && order.customerName !== order.companyName && (
                      <div className="text-xs text-slate-600">Contact: {order.customerName}</div>
                    )}
                    {order.customerPhone && (
                      <div className="text-xs text-slate-600 flex items-center gap-1">
                        <Phone className="w-3 h-3 text-slate-400" />
                        <span>{order.customerPhone}</span>
                      </div>
                    )}
                    {order.customerGstin && (
                      <div className="text-xs text-slate-600">
                        GSTIN: <span className="font-mono font-bold text-slate-800">{order.customerGstin}</span>
                      </div>
                    )}
                    {order.billingAddress && (
                      <div className="text-xs text-slate-500 flex items-start gap-1 pt-1">
                        <MapPin className="w-3 h-3 text-slate-400 shrink-0 mt-0.5" />
                        <span>{order.billingAddress}</span>
                      </div>
                    )}
                  </div>

                  <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-400 uppercase tracking-wider">
                      <Calendar className="w-3.5 h-3.5 text-brand-600" />
                      <span>Order References</span>
                    </div>
                    <div className="text-xs text-slate-600 flex justify-between">
                      <span className="text-slate-400">Order Date:</span>
                      <span className="font-semibold">{new Date(order.createdAt).toLocaleDateString('en-GB')}</span>
                    </div>
                    {order.customerPoNumber && (
                      <div className="text-xs text-slate-600 flex justify-between">
                        <span className="text-slate-400">PO Number:</span>
                        <span className="font-mono font-bold text-indigo-700">{order.customerPoNumber}</span>
                      </div>
                    )}
                    {order.customerPoDate && (
                      <div className="text-xs text-slate-600 flex justify-between">
                        <span className="text-slate-400">PO Date:</span>
                        <span className="font-semibold">{new Date(order.customerPoDate).toLocaleDateString('en-GB')}</span>
                      </div>
                    )}
                    {quoteId && (
                      <div className="text-xs text-slate-600 flex items-center justify-between">
                        <span className="text-slate-400">Linked Quotation:</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenQuotation(quoteId)}
                            disabled={isOpeningQuotation}
                            className="inline-flex items-center gap-1 font-mono font-bold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 px-2 py-0.5 rounded text-xs transition-colors cursor-pointer"
                            title="Open full Quotation viewer"
                          >
                            <FileText className="w-3 h-3 text-sky-600" />
                            <span>{quoteNumber}</span>
                          </button>
                          <a
                            href={`/quote/${quoteId}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-0.5 text-slate-400 hover:text-sky-600 transition-colors"
                            title="Open public quotation portal"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    )}
                    {enquiryId && (
                      <div className="text-xs text-slate-600 flex items-center justify-between">
                        <span className="text-slate-400">Linked Enquiry:</span>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            navigate(`/enquiries/${enquiryId}`);
                          }}
                          className="inline-flex items-center gap-1 font-mono font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-2 py-0.5 rounded text-xs transition-colors cursor-pointer"
                          title="Navigate to Enquiry"
                        >
                          <ClipboardList className="w-3 h-3 text-indigo-600" />
                          <span>{enquiryCode}</span>
                          <ExternalLink className="w-3 h-3 text-indigo-500" />
                        </button>
                      </div>
                    )}
                    {order.createdBy?.name && (
                      <div className="text-xs text-slate-600 flex justify-between">
                        <span className="text-slate-400">Booked By:</span>
                        <span className="font-semibold">{order.createdBy.name}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Shipping Destination */}
                {order.shippingAddress && (
                  <div className="p-3.5 bg-white rounded-xl border border-slate-200 text-xs text-slate-600 flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold text-slate-800">Shipping Delivery Destination:</span>{' '}
                      <span>{order.shippingAddress}</span>
                    </div>
                  </div>
                )}

                {/* Line Items Table */}
                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Ordered Items & Quantities
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50/50 border-b border-slate-200 text-slate-500">
                        <tr>
                          <th className="py-2.5 px-3 w-10 text-center">#</th>
                          <th className="py-2.5 px-3">Description</th>
                          <th className="py-2.5 px-3 text-center">HSN</th>
                          <th className="py-2.5 px-3 text-center">Qty</th>
                          <th className="py-2.5 px-3 text-right">Rate (₹)</th>
                          <th className="py-2.5 px-3 text-center">GST %</th>
                          <th className="py-2.5 px-3 text-right">Total (₹)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {lineItems.length > 0 ? (
                          lineItems.map((item, idx) => {
                            const qty = Number(item.quantity) || 1;
                            const price = Number(item.unitPrice) || 0;
                            const lineTotal = qty * price;
                            return (
                              <tr key={idx} className="hover:bg-slate-50/50">
                                <td className="py-2.5 px-3 text-center text-slate-400 font-mono">{idx + 1}</td>
                                <td className="py-2.5 px-3 font-medium text-slate-900">
                                  {item.description || item.name}
                                  {item.code && <span className="ml-1 text-[10px] text-slate-400 font-mono">[{item.code}]</span>}
                                </td>
                                <td className="py-2.5 px-3 text-center font-mono text-slate-500">{item.hsnCode || '3917'}</td>
                                <td className="py-2.5 px-3 text-center font-bold text-slate-800">{qty} {item.unit || 'Pcs'}</td>
                                <td className="py-2.5 px-3 text-right font-mono text-slate-700">{price.toFixed(2)}</td>
                                <td className="py-2.5 px-3 text-center text-slate-500">{item.taxRate || 18}%</td>
                                <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">{lineTotal.toFixed(2)}</td>
                              </tr>
                            );
                          })
                        ) : (
                          <tr>
                            <td colSpan={7} className="py-6 text-center text-slate-400 italic">
                              No specific line items recorded. Total order value: ₹{totalAmount.toLocaleString('en-IN')}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Financial Summary */}
                  <div className="bg-slate-50 p-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="text-xs text-slate-500">
                      Total in words: <span className="font-semibold text-slate-800">{numberToWordsINR(totalAmount)}</span>
                    </div>

                    <div className="space-y-1.5 sm:min-w-[240px] text-xs">
                      <div className="flex justify-between text-slate-600">
                        <span>Subtotal:</span>
                        <span className="font-mono">₹{subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>Tax / GST:</span>
                        <span className="font-mono">₹{taxAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                      </div>
                      <div className="flex justify-between font-bold text-sm text-slate-900 pt-1 border-t border-slate-200">
                        <span>Grand Total:</span>
                        <span className="font-mono text-brand-700">₹{totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                      </div>
                      <div className="flex justify-between text-emerald-700 font-semibold pt-1">
                        <span>Advance Paid:</span>
                        <span className="font-mono">₹{advance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                      </div>
                      <div className="flex justify-between text-rose-700 font-bold">
                        <span>Balance Due:</span>
                        <span className="font-mono">₹{balance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Dispatch Overview Badge if dispatched */}
                {order.transporterName && (
                  <div className="p-4 bg-emerald-50/60 rounded-xl border border-emerald-200 flex items-center justify-between text-xs text-emerald-950">
                    <div className="flex items-center gap-3">
                      <Truck className="w-5 h-5 text-emerald-600 shrink-0" />
                      <div>
                        <div className="font-bold text-emerald-900">
                          Dispatched via {order.transporterName}
                        </div>
                        <div className="text-emerald-700 text-[11px] mt-0.5">
                          {order.lrNumber && <span>LR No: <strong className="font-mono">{order.lrNumber}</strong> • </span>}
                          {order.vehicleNumber && <span>Vehicle: <strong className="font-mono">{order.vehicleNumber}</strong> • </span>}
                          {order.ewayBillNumber && <span>E-Way Bill: <strong className="font-mono">{order.ewayBillNumber}</strong></span>}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('dispatch')}
                      className="px-3 py-1 bg-white border border-emerald-300 text-emerald-800 rounded-lg text-xs font-bold hover:bg-emerald-50 transition-colors cursor-pointer"
                    >
                      Edit Logistics
                    </button>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'dispatch' && (
              <div className="p-5 bg-white rounded-xl border border-slate-200 shadow-2xs space-y-5">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Dispatch & Transport Details</h3>
                    <p className="text-xs text-slate-500">Record Bilty / LR details and track outbound vehicle dispatch</p>
                  </div>
                  {dispatchSuccess && (
                    <span className="text-xs font-bold text-emerald-600 flex items-center gap-1">
                      <Check className="w-4 h-4" /> Logistics Saved!
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Transporter / Transport Service
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. V-Trans, TCI Express, SafeXpress"
                      value={transporterName}
                      onChange={(e) => setTransporterName(e.target.value)}
                      className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      LR / Bilty / Consignment Number
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. VT-992384"
                      value={lrNumber}
                      onChange={(e) => setLrNumber(e.target.value)}
                      className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand-500 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Truck / Vehicle Number
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. MH 12 RN 8841"
                      value={vehicleNumber}
                      onChange={(e) => setVehicleNumber(e.target.value)}
                      className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand-500 font-mono uppercase"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      E-Way Bill Number
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 241088492019"
                      value={ewayBillNumber}
                      onChange={(e) => setEwayBillNumber(e.target.value)}
                      className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand-500 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Expected Delivery Date
                    </label>
                    <input
                      type="date"
                      value={expectedDeliveryDate}
                      onChange={(e) => setExpectedDeliveryDate(e.target.value)}
                      className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Delivery Destination
                    </label>
                    <input
                      type="text"
                      disabled
                      value={order.shippingAddress || order.billingAddress || 'N/A'}
                      className="w-full text-xs px-3 py-2 border border-slate-200 bg-slate-50 text-slate-500 rounded-lg"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-slate-200">
                  <button
                    type="button"
                    disabled={isUpdatingDispatch}
                    onClick={() => handleSaveDispatch(false)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Save Logistics Details
                  </button>

                  <button
                    type="button"
                    disabled={isUpdatingDispatch}
                    onClick={() => handleSaveDispatch(true)}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                  >
                    {isUpdatingDispatch ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Truck className="w-3.5 h-3.5" />
                    )}
                    <span>Save & Mark as Dispatched</span>
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'payment' && (
              <div className="space-y-5">
                {/* Status Transition Panel */}
                <div className="p-5 bg-white rounded-xl border border-slate-200 shadow-2xs space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Order Lifecycle Status</h3>
                      <p className="text-xs text-slate-500">Advance order across commercial & fulfillment stages</p>
                    </div>
                    {statusSuccess && (
                      <span className="text-xs font-bold text-emerald-600 flex items-center gap-1">
                        <Check className="w-4 h-4" /> Status Updated!
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Current Status
                      </label>
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value as SalesOrderStatus)}
                        className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand-500 font-bold"
                      >
                        <option value="DRAFT">DRAFT</option>
                        <option value="CONFIRMED">CONFIRMED (Order Booked)</option>
                        <option value="IN_PACKING">IN_PACKING (Warehouse)</option>
                        <option value="PARTIALLY_DISPATCHED">PARTIALLY_DISPATCHED</option>
                        <option value="DISPATCHED">DISPATCHED (In Transit)</option>
                        <option value="DELIVERED">DELIVERED</option>
                        <option value="CANCELLED">CANCELLED</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Change Reason / Audit Note
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Advance cleared, loading truck #4"
                        value={statusNotes}
                        onChange={(e) => setStatusNotes(e.target.value)}
                        className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand-500"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end pt-3">
                    <button
                      type="button"
                      disabled={isUpdatingStatus}
                      onClick={handleSaveStatus}
                      className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                    >
                      {isUpdatingStatus && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Update Status</span>
                    </button>
                  </div>
                </div>

                {/* Commercial / Payment Panel */}
                <div className="p-5 bg-white rounded-xl border border-slate-200 shadow-2xs space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Commercial & Payment Terms</h3>
                      <p className="text-xs text-slate-500">Record customer advance amount and update payment stage</p>
                    </div>
                    {paymentSuccess && (
                      <span className="text-xs font-bold text-emerald-600 flex items-center gap-1">
                        <Check className="w-4 h-4" /> Payment Details Saved!
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Payment Status
                      </label>
                      <select
                        value={paymentStatus}
                        onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
                        className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand-500"
                      >
                        <option value="UNPAID">UNPAID</option>
                        <option value="ADVANCE_RECEIVED">ADVANCE RECEIVED</option>
                        <option value="PARTIALLY_PAID">PARTIALLY PAID</option>
                        <option value="FULLY_PAID">FULLY PAID</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Advance Amount Received (₹)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={advanceAmount}
                        onChange={(e) => setAdvanceAmount(e.target.value)}
                        className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand-500 font-mono font-bold"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Payment Terms
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. 50% advance, balance against LR"
                        value={paymentTerms}
                        onChange={(e) => setPaymentTerms(e.target.value)}
                        className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        UTR / Transaction Reference
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. NEFT/IMPS UTR #1092837482"
                        value={paymentReference}
                        onChange={(e) => setPaymentReference(e.target.value)}
                        className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand-500 font-mono"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end pt-3">
                    <button
                      type="button"
                      disabled={isUpdatingPayment}
                      onClick={handleSavePayment}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                    >
                      {isUpdatingPayment && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Save Payment Info</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Printable Sales Order Confirmation Slip (Rendered only on print) */}
      <div id="sales-order-printable-slip" className="hidden print:block p-8 bg-white font-sans text-slate-900">
        <div className="border-b-2 border-slate-900 pb-4 mb-4 flex justify-between items-start">
          <div>
            <h1 className="text-2xl font-black tracking-tight text-slate-900">HB POLYTECH INDUSTRIES</h1>
            <p className="text-xs text-slate-600">Manufacturers of Premium Quality HDPE, Sprinkler & Drip Pipes</p>
            <p className="text-xs text-slate-500">Reg. Office & Works: Pune, Maharashtra | GSTIN: 27AABCH1234F1Z5</p>
          </div>
          <div className="text-right">
            <h2 className="text-lg font-bold text-slate-800">SALES ORDER CONFIRMATION</h2>
            <p className="font-mono font-bold text-sm text-slate-900">{order.orderNumber || 'SO'}</p>
            <p className="text-xs text-slate-600">Date: {new Date(order.createdAt).toLocaleDateString('en-GB')}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6 mb-6 text-xs border border-slate-300 p-4 rounded-lg">
          <div>
            <h3 className="font-bold uppercase text-slate-500 mb-1">Customer / Consignee:</h3>
            <p className="font-bold text-sm">{order.companyName || order.customerName}</p>
            {order.customerPhone && <p>Phone: {order.customerPhone}</p>}
            {order.customerGstin && <p className="font-mono">GSTIN: {order.customerGstin}</p>}
            {order.billingAddress && <p className="text-slate-600 mt-1">Billing: {order.billingAddress}</p>}
          </div>

          <div>
            <h3 className="font-bold uppercase text-slate-500 mb-1">Dispatch / Transport Info:</h3>
            <p>Transporter: <strong>{order.transporterName || 'Pending Assignment'}</strong></p>
            <p>LR / Bilty No: <strong className="font-mono">{order.lrNumber || 'Pending'}</strong></p>
            <p>Vehicle No: <strong className="font-mono">{order.vehicleNumber || 'Pending'}</strong></p>
            <p>E-Way Bill: <strong className="font-mono">{order.ewayBillNumber || 'Pending'}</strong></p>
            {order.shippingAddress && <p className="text-slate-600 mt-1">Delivery Destination: {order.shippingAddress}</p>}
          </div>
        </div>

        <table className="w-full text-xs border border-slate-300 mb-6">
          <thead className="bg-slate-100 border-b border-slate-300">
            <tr>
              <th className="py-2 px-3 text-center border-r border-slate-300 w-10">#</th>
              <th className="py-2 px-3 text-left border-r border-slate-300">Product / Specification</th>
              <th className="py-2 px-3 text-center border-r border-slate-300">HSN</th>
              <th className="py-2 px-3 text-center border-r border-slate-300">Quantity</th>
              <th className="py-2 px-3 text-right border-r border-slate-300">Rate (₹)</th>
              <th className="py-2 px-3 text-right">Amount (₹)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {lineItems.map((item, idx) => (
              <tr key={idx}>
                <td className="py-2 px-3 text-center border-r border-slate-200 font-mono">{idx + 1}</td>
                <td className="py-2 px-3 border-r border-slate-200 font-medium">{item.description || item.name}</td>
                <td className="py-2 px-3 text-center border-r border-slate-200 font-mono">{item.hsnCode || '3917'}</td>
                <td className="py-2 px-3 text-center border-r border-slate-200 font-bold">{item.quantity} {item.unit || 'Pcs'}</td>
                <td className="py-2 px-3 text-right border-r border-slate-200 font-mono">{(Number(item.unitPrice) || 0).toFixed(2)}</td>
                <td className="py-2 px-3 text-right font-mono font-bold">{((Number(item.quantity) || 1) * (Number(item.unitPrice) || 0)).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t-2 border-slate-900 font-bold bg-slate-50">
            <tr>
              <td colSpan={4} className="py-2 px-3 text-left border-r border-slate-200">
                Amount in words: {numberToWordsINR(totalAmount)}
              </td>
              <td className="py-2 px-3 text-right border-r border-slate-200">Grand Total:</td>
              <td className="py-2 px-3 text-right font-mono">₹{totalAmount.toFixed(2)}</td>
            </tr>
          </tfoot>
        </table>

        <div className="flex justify-between items-end text-xs pt-8 border-t border-slate-300">
          <div>
            <p className="font-semibold text-slate-700">Terms & Conditions:</p>
            <p className="text-slate-500">• Goods once dispatched travel at consignee's risk.</p>
            <p className="text-slate-500">• Subject to Pune Jurisdiction.</p>
          </div>
          <div className="text-center">
            <div className="w-40 border-b border-slate-400 mb-1 pb-8" />
            <p className="font-bold text-slate-800">Authorized Signatory</p>
            <p className="text-[10px] text-slate-500">For HB Polytech Industries</p>
          </div>
        </div>
      </div>

      {/* Nested Quotation Viewer Modal */}
      <ViewQuotationModal
        quotation={viewingQuotation}
        isOpen={Boolean(viewingQuotation)}
        onClose={() => setViewingQuotation(null)}
      />
    </>
  );
};
