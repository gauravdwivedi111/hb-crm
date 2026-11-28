import {
  Prisma,
  SalesOrderStatus,
  PaymentStatus,
  ActivityType,
  EnquiryStatus,
  Role,
} from '@prisma/client';
import { prisma } from '../prisma/client.js';
import { AuthUserPayload } from '../types/auth.types.js';
import {
  canAccessEnquiry,
  getSubordinateUserIds,
  isHierarchicalManager,
} from './enquiry.access.js';
import {
  NotFoundError,
  BadRequestError,
  ForbiddenError,
} from '../utils/errors.js';

export interface SalesOrderLineItem {
  id?: string;
  code?: string;
  name?: string;
  description: string;
  packSize?: string;
  unit?: string;
  hsnCode?: string;
  taxRate: number;
  unitPrice: number;
  quantity: number;
  amount?: number;
}

export interface CreateSalesOrderInput {
  quotationId?: string;
  enquiryId?: string;
  customerId?: string;
  customerPoNumber?: string;
  customerPoDate?: string | Date;
  customerName?: string;
  customerPhone?: string;
  companyName?: string;
  billingAddress?: string;
  shippingAddress?: string;
  customerGstin?: string;
  subtotal?: number | string | Prisma.Decimal;
  taxAmount?: number | string | Prisma.Decimal;
  totalAmount?: number | string | Prisma.Decimal;
  advanceAmount?: number | string | Prisma.Decimal;
  paymentTerms?: string;
  paymentReference?: string;
  items?: SalesOrderLineItem[];
  transporterName?: string;
  lrNumber?: string;
  vehicleNumber?: string;
  ewayBillNumber?: string;
  expectedDeliveryDate?: string | Date;
  notes?: string;
}

export interface UpdateSalesOrderStatusInput {
  status: SalesOrderStatus;
  notes?: string;
}

export interface UpdateDispatchInput {
  transporterName?: string;
  lrNumber?: string;
  vehicleNumber?: string;
  ewayBillNumber?: string;
  expectedDeliveryDate?: string | Date;
  dispatchedAt?: string | Date;
  markDispatched?: boolean;
}

export interface UpdatePaymentInput {
  paymentStatus?: PaymentStatus;
  advanceAmount?: number | string | Prisma.Decimal;
  paymentTerms?: string;
  paymentReference?: string;
}

export interface ListSalesOrdersQuery {
  page?: number;
  limit?: number;
  status?: SalesOrderStatus;
  paymentStatus?: PaymentStatus;
  search?: string;
  customerId?: string;
  enquiryId?: string;
}

export async function buildSalesOrderAccessFilter(
  user: AuthUserPayload,
): Promise<Prisma.SalesOrderWhereInput> {
  if (user.role === Role.ADMIN) {
    return {};
  }

  if (user.role === Role.EMPLOYEE) {
    return {
      OR: [
        { createdById: user.userId },
        {
          enquiry: {
            OR: [
              { assignedToId: user.userId },
              { createdById: user.userId },
            ],
          },
        },
      ],
    };
  }

  if (isHierarchicalManager(user.role)) {
    const subordinateIds = await getSubordinateUserIds(user.userId);
    const accessibleUserIds = [user.userId, ...subordinateIds];

    return {
      OR: [
        { createdById: { in: accessibleUserIds } },
        { enquiry: null },
        { enquiry: { assignedToId: null } },
        { enquiry: { assignedToId: { in: accessibleUserIds } } },
        { enquiry: { createdById: { in: accessibleUserIds } } },
      ],
    };
  }

  return { createdById: user.userId };
}

export class SalesOrderService {
  /**
   * Generates the next sequential order number (e.g., SO-1001) in constant time.
   */
  private async generateNextOrderNumber(): Promise<string> {
    const recentOrders = await prisma.salesOrder.findMany({
      where: { orderNumber: { not: null } },
      orderBy: { createdAt: 'desc' },
      take: 25,
      select: { orderNumber: true },
    });

    let maxNum = 1000;
    for (const item of recentOrders) {
      const match = item.orderNumber ? item.orderNumber.match(/SO-(\d+)/) : null;
      if (match && match[1]) {
        const n = parseInt(match[1], 10);
        if (!isNaN(n) && n > maxNum) maxNum = n;
      }
    }

    if (maxNum === 1000) {
      const count = await prisma.salesOrder.count();
      maxNum = 1000 + count;
    }

    return `SO-${maxNum + 1}`;
  }

  /**
   * Lists sales orders with pagination, filtering, search, and access control.
   */
  public async listSalesOrders(user: AuthUserPayload, query: ListSalesOrdersQuery) {
    const accessFilter = await buildSalesOrderAccessFilter(user);

    const conditions: Prisma.SalesOrderWhereInput[] = [accessFilter];

    if (query.status) {
      conditions.push({ status: query.status });
    }

    if (query.paymentStatus) {
      conditions.push({ paymentStatus: query.paymentStatus });
    }

    if (query.customerId) {
      conditions.push({ customerId: query.customerId });
    }

    if (query.enquiryId) {
      conditions.push({ enquiryId: query.enquiryId });
    }

    if (query.search && query.search.trim() !== '') {
      const term = query.search.trim();
      conditions.push({
        OR: [
          { orderNumber: { contains: term, mode: 'insensitive' } },
          { customerPoNumber: { contains: term, mode: 'insensitive' } },
          { customerName: { contains: term, mode: 'insensitive' } },
          { companyName: { contains: term, mode: 'insensitive' } },
          { customerPhone: { contains: term, mode: 'insensitive' } },
          { transporterName: { contains: term, mode: 'insensitive' } },
          { lrNumber: { contains: term, mode: 'insensitive' } },
          { vehicleNumber: { contains: term, mode: 'insensitive' } },
          { ewayBillNumber: { contains: term, mode: 'insensitive' } },
          { customerGstin: { contains: term, mode: 'insensitive' } },
        ],
      });
    }

    const where: Prisma.SalesOrderWhereInput = { AND: conditions };
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 10));
    const skip = (page - 1) * limit;

    const [total, orders, metricsAgg] = await Promise.all([
      prisma.salesOrder.count({ where }),
      prisma.salesOrder.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          createdBy: {
            select: { id: true, name: true, email: true, role: true, phone: true },
          },
          customer: {
            select: { id: true, name: true, companyName: true, phone: true, email: true, location: true, gstNumber: true },
          },
          enquiry: {
            select: {
              id: true,
              enquiryCode: true,
              status: true,
              companyName: true,
              phone: true,
              quotations: {
                orderBy: { createdAt: 'desc' },
                take: 1,
                select: { id: true, quotationNumber: true, status: true, totalAmount: true },
              },
            },
          },
          quotation: {
            select: { id: true, quotationNumber: true, status: true, totalAmount: true },
          },
        },
      }),
      prisma.salesOrder.groupBy({
        by: ['status'],
        where: accessFilter,
        _count: { _all: true },
        _sum: { totalAmount: true },
      }),
    ]);

    // Build dashboard metrics
    const statusCounts: Record<string, { count: number; totalValue: number }> = {};
    let grandTotalValue = 0;
    let totalOrderCount = 0;

    for (const group of metricsAgg) {
      const count = group._count._all || 0;
      const sum = group._sum.totalAmount ? Number(group._sum.totalAmount) : 0;
      statusCounts[group.status] = { count, totalValue: sum };
      totalOrderCount += count;
      grandTotalValue += sum;
    }

    return {
      data: orders,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      metrics: {
        totalOrderCount,
        grandTotalValue,
        statusCounts,
      },
    };
  }

  /**
   * Retrieves a single sales order by ID.
   */
  public async getSalesOrderById(user: AuthUserPayload, id: string) {
    const order = await prisma.salesOrder.findUnique({
      where: { id },
      include: {
        createdBy: {
          select: { id: true, name: true, email: true, role: true, phone: true },
        },
        customer: true,
        enquiry: {
          include: {
            assignedTo: { select: { id: true, name: true, email: true, phone: true } },
            quotations: {
              orderBy: { createdAt: 'desc' },
              take: 1,
            },
          },
        },
        quotation: true,
      },
    });

    if (!order) {
      throw new NotFoundError('Sales order not found.');
    }

    // Authorization check
    if (user.role !== Role.ADMIN && order.createdById !== user.userId) {
      if (order.enquiryId) {
        const canAccess = await canAccessEnquiry(user, order.enquiryId);
        if (!canAccess) {
          throw new ForbiddenError('You do not have access to this sales order.');
        }
      } else if (isHierarchicalManager(user.role)) {
        const subordinates = await getSubordinateUserIds(user.userId);
        if (!subordinates.includes(order.createdById)) {
          throw new ForbiddenError('You do not have access to this sales order.');
        }
      } else {
        throw new ForbiddenError('You do not have access to this sales order.');
      }
    }

    return order;
  }

  /**
   * Creates a new sales order (either converted from a quotation, an enquiry, or standalone).
   */
  public async createSalesOrder(user: AuthUserPayload, input: CreateSalesOrderInput) {
    let customerId = input.customerId;
    let enquiryId = input.enquiryId;
    let quotationId = input.quotationId;

    let customerName = input.customerName || '';
    let customerPhone = input.customerPhone || '';
    let companyName = input.companyName || '';
    let customerGstin = input.customerGstin || '';
    let billingAddress = input.billingAddress || '';
    let shippingAddress = input.shippingAddress || '';
    let paymentTerms = input.paymentTerms || '';
    let items = input.items || [];

    let calculatedSubtotal = 0;
    let calculatedTax = 0;
    let calculatedTotal = 0;

    // Case 1: Conversion from an existing Quotation
    if (quotationId) {
      const quotation = await prisma.quotation.findUnique({
        where: { id: quotationId },
        include: {
          enquiry: {
            include: { customer: true },
          },
        },
      });

      if (!quotation) {
        throw new NotFoundError('Source quotation not found.');
      }

      if (quotation.enquiry) {
        const hasAccess = await canAccessEnquiry(user, quotation.enquiry.id);
        if (!hasAccess) {
          throw new ForbiddenError('You do not have access to convert this quotation.');
        }
        enquiryId = quotation.enquiry.id;
        customerId = quotation.enquiry.customerId;
        customerName = customerName || quotation.customerName || quotation.enquiry.customer?.name || '';
        customerPhone = customerPhone || quotation.customerPhone || quotation.enquiry.customer?.phone || quotation.enquiry.phone || '';
        companyName = companyName || quotation.companyName || quotation.enquiry.companyName || quotation.enquiry.customer?.companyName || '';
        customerGstin = customerGstin || quotation.enquiry.gstNumber || quotation.enquiry.customer?.gstNumber || '';
        billingAddress = billingAddress || quotation.enquiry.location || quotation.enquiry.customer?.location || '';
        shippingAddress = shippingAddress || billingAddress;
      }

      paymentTerms = paymentTerms || quotation.terms || '';

      if ((!items || items.length === 0) && quotation.items) {
        try {
          if (Array.isArray(quotation.items)) {
            items = quotation.items as unknown as SalesOrderLineItem[];
          } else if (typeof quotation.items === 'object') {
            const qObj = quotation.items as Record<string, unknown>;
            items = (qObj.lineItems || qObj.items || []) as SalesOrderLineItem[];
          }
        } catch {
          items = [];
        }
      }

      if (input.subtotal == null && quotation.subtotal) {
        calculatedSubtotal = Number(quotation.subtotal);
      }
      if (input.taxAmount == null && quotation.taxAmount) {
        calculatedTax = Number(quotation.taxAmount);
      }
      if (input.totalAmount == null && quotation.totalAmount) {
        calculatedTotal = Number(quotation.totalAmount);
      }
    } else if (enquiryId) {
      // Case 2: Conversion from an Enquiry
      const enquiry = await prisma.enquiry.findUnique({
        where: { id: enquiryId },
        include: {
          customer: true,
          quotations: {
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
      });

      if (!enquiry) {
        throw new NotFoundError('Target enquiry not found.');
      }

      const hasAccess = await canAccessEnquiry(user, enquiry.id);
      if (!hasAccess) {
        throw new ForbiddenError('You do not have access to this enquiry.');
      }

      customerId = enquiry.customerId;
      customerName = customerName || enquiry.customer?.name || enquiry.companyName || '';
      customerPhone = customerPhone || enquiry.customer?.phone || enquiry.phone || '';
      companyName = companyName || enquiry.companyName || enquiry.customer?.companyName || '';
      customerGstin = customerGstin || enquiry.gstNumber || enquiry.customer?.gstNumber || '';
      billingAddress = billingAddress || enquiry.location || enquiry.customer?.location || '';
      shippingAddress = shippingAddress || billingAddress;

      // Automatically map latest quotation from enquiry if not explicitly provided
      if (!quotationId && enquiry.quotations && enquiry.quotations.length > 0) {
        const latestQuote = enquiry.quotations[0];
        if (latestQuote) {
          quotationId = latestQuote.id;
          paymentTerms = paymentTerms || latestQuote.terms || '';

          if ((!items || items.length === 0) && latestQuote.items) {
            try {
              if (Array.isArray(latestQuote.items)) {
                items = latestQuote.items as unknown as SalesOrderLineItem[];
              } else if (typeof latestQuote.items === 'object') {
                const qObj = latestQuote.items as Record<string, unknown>;
                items = (qObj.lineItems || qObj.items || []) as SalesOrderLineItem[];
              }
            } catch {
              items = [];
            }
          }

          if (input.subtotal == null && latestQuote.subtotal) {
            calculatedSubtotal = Number(latestQuote.subtotal);
          }
          if (input.taxAmount == null && latestQuote.taxAmount) {
            calculatedTax = Number(latestQuote.taxAmount);
          }
          if (input.totalAmount == null && latestQuote.totalAmount) {
            calculatedTotal = Number(latestQuote.totalAmount);
          }
        }
      }
    }

    // If customerId is still missing, find or create customer by phone
    if (!customerId) {
      if (!customerPhone || customerPhone.trim() === '') {
        throw new BadRequestError('Customer phone number is required.');
      }

      let customer = await prisma.customer.findFirst({
        where: { phone: customerPhone.trim() },
      });

      if (!customer) {
        customer = await prisma.customer.create({
          data: {
            name: customerName || 'Valued Customer',
            phone: customerPhone.trim(),
            companyName: companyName || null,
            location: billingAddress || null,
            gstNumber: customerGstin || null,
            assignedToId: user.userId,
          },
        });
      }
      customerId = customer.id;
    }

    // Calculate line totals if items provided
    if (items && items.length > 0) {
      let sub = 0;
      let tax = 0;
      for (const item of items) {
        const qty = Number(item.quantity) || 1;
        const price = Number(item.unitPrice) || 0;
        const taxRate = Number(item.taxRate) || 0;
        const lineTotal = qty * price;
        const lineTax = lineTotal * (taxRate / 100);
        sub += lineTotal;
        tax += lineTax;
      }
      calculatedSubtotal = sub;
      calculatedTax = tax;
      calculatedTotal = sub + tax;
    }

    const finalSubtotal = input.subtotal != null
      ? new Prisma.Decimal(input.subtotal.toString())
      : new Prisma.Decimal(calculatedSubtotal.toFixed(2));

    const finalTaxAmount = input.taxAmount != null
      ? new Prisma.Decimal(input.taxAmount.toString())
      : new Prisma.Decimal(calculatedTax.toFixed(2));

    const finalTotalAmount = input.totalAmount != null
      ? new Prisma.Decimal(input.totalAmount.toString())
      : new Prisma.Decimal(calculatedTotal.toFixed(2));

    const advanceNum = input.advanceAmount != null ? Number(input.advanceAmount) : 0;
    const finalAdvanceAmount = new Prisma.Decimal(advanceNum.toFixed(2));
    const finalBalanceAmount = new Prisma.Decimal((Number(finalTotalAmount) - advanceNum).toFixed(2));

    let initialPaymentStatus: PaymentStatus = PaymentStatus.UNPAID;
    if (advanceNum > 0) {
      if (advanceNum >= Number(finalTotalAmount)) {
        initialPaymentStatus = PaymentStatus.FULLY_PAID;
      } else {
        initialPaymentStatus = PaymentStatus.ADVANCE_RECEIVED;
      }
    }

    const nextOrderNumber = await this.generateNextOrderNumber();

    const result = await prisma.$transaction(async (tx) => {
      const order = await tx.salesOrder.create({
        data: {
          orderNumber: nextOrderNumber,
          enquiryId: enquiryId || null,
          quotationId: quotationId || null,
          customerId,
          createdById: user.userId,
          status: SalesOrderStatus.CONFIRMED,
          paymentStatus: initialPaymentStatus,
          customerPoNumber: input.customerPoNumber?.trim() || null,
          customerPoDate: input.customerPoDate ? new Date(input.customerPoDate) : null,
          customerName: customerName.trim() || null,
          customerPhone: customerPhone.trim() || null,
          companyName: companyName.trim() || null,
          billingAddress: billingAddress.trim() || null,
          shippingAddress: shippingAddress.trim() || null,
          customerGstin: customerGstin.trim() || null,
          subtotal: finalSubtotal,
          taxAmount: finalTaxAmount,
          totalAmount: finalTotalAmount,
          advanceAmount: finalAdvanceAmount,
          balanceAmount: finalBalanceAmount,
          paymentTerms: paymentTerms.trim() || null,
          paymentReference: input.paymentReference?.trim() || null,
          items: items.length > 0 ? (items as unknown as Prisma.InputJsonValue) : Prisma.JsonNull,
          transporterName: input.transporterName?.trim() || null,
          lrNumber: input.lrNumber?.trim() || null,
          vehicleNumber: input.vehicleNumber?.trim() || null,
          ewayBillNumber: input.ewayBillNumber?.trim() || null,
          expectedDeliveryDate: input.expectedDeliveryDate ? new Date(input.expectedDeliveryDate) : null,
          notes: input.notes?.trim() || null,
        },
        include: {
          createdBy: {
            select: { id: true, name: true, email: true, role: true, phone: true },
          },
          customer: true,
          enquiry: true,
          quotation: true,
        },
      });

      // If created from quotation, ensure quotation is marked ACCEPTED
      if (quotationId) {
        await tx.quotation.update({
          where: { id: quotationId },
          data: {
            status: 'ACCEPTED',
            respondedAt: new Date(),
          },
        });
      }

      // If created from enquiry, add activity and transition to CONVERTED if applicable
      if (enquiryId) {
        await tx.activity.create({
          data: {
            enquiryId,
            userId: user.userId,
            type: ActivityType.SALES_ORDER_CREATED,
            description: `Generated Sales Order ${nextOrderNumber} for ₹${finalTotalAmount.toString()}${
              input.customerPoNumber ? ` (PO Ref: ${input.customerPoNumber})` : ''
            }`,
          },
        });

        await tx.enquiry.update({
          where: { id: enquiryId },
          data: {
            status: EnquiryStatus.CONVERTED,
          },
        });
      }

      // Audit Log
      await tx.auditLog.create({
        data: {
          userId: user.userId,
          action: 'CREATE_SALES_ORDER',
          entityType: 'SalesOrder',
          entityId: order.id,
          metadata: {
            orderNumber: nextOrderNumber,
            totalAmount: finalTotalAmount.toString(),
            quotationId: quotationId || null,
            enquiryId: enquiryId || null,
          },
        },
      });

      return order;
    });

    return result;
  }

  /**
   * Updates sales order lifecycle status (e.g. DRAFT -> CONFIRMED -> IN_PACKING -> DISPATCHED -> DELIVERED / CANCELLED).
   */
  public async updateSalesOrderStatus(
    user: AuthUserPayload,
    id: string,
    input: UpdateSalesOrderStatusInput,
  ) {
    const order = await this.getSalesOrderById(user, id);

    const updateData: Prisma.SalesOrderUpdateInput = {
      status: input.status,
    };

    if (input.notes) {
      updateData.notes = order.notes
        ? `${order.notes}\n[${new Date().toISOString().split('T')[0]}] Status changed to ${input.status}: ${input.notes}`
        : input.notes;
    }

    if (input.status === SalesOrderStatus.DISPATCHED && !order.dispatchedAt) {
      updateData.dispatchedAt = new Date();
    }

    const updated = await prisma.$transaction(async (tx) => {
      const res = await tx.salesOrder.update({
        where: { id },
        data: updateData,
        include: {
          createdBy: { select: { id: true, name: true, email: true, role: true } },
          customer: true,
          enquiry: true,
          quotation: true,
        },
      });

      if (order.enquiryId) {
        await tx.activity.create({
          data: {
            enquiryId: order.enquiryId,
            userId: user.userId,
            type: ActivityType.STATUS_CHANGED,
            description: `Sales Order ${order.orderNumber || ''} status updated to ${input.status}${
              input.notes ? `: ${input.notes}` : ''
            }`,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          userId: user.userId,
          action: 'UPDATE_SALES_ORDER_STATUS',
          entityType: 'SalesOrder',
          entityId: id,
          metadata: {
            oldStatus: order.status,
            newStatus: input.status,
            notes: input.notes || null,
          },
        },
      });

      return res;
    });

    return updated;
  }

  /**
   * Updates logistical dispatch details (Transporter, LR No, Vehicle No, E-Way Bill).
   */
  public async updateDispatchDetails(
    user: AuthUserPayload,
    id: string,
    input: UpdateDispatchInput,
  ) {
    const order = await this.getSalesOrderById(user, id);

    const updateData: Prisma.SalesOrderUpdateInput = {};

    if (input.transporterName !== undefined) updateData.transporterName = input.transporterName?.trim() || null;
    if (input.lrNumber !== undefined) updateData.lrNumber = input.lrNumber?.trim() || null;
    if (input.vehicleNumber !== undefined) updateData.vehicleNumber = input.vehicleNumber?.trim() || null;
    if (input.ewayBillNumber !== undefined) updateData.ewayBillNumber = input.ewayBillNumber?.trim() || null;
    if (input.expectedDeliveryDate !== undefined) {
      updateData.expectedDeliveryDate = input.expectedDeliveryDate ? new Date(input.expectedDeliveryDate) : null;
    }
    if (input.dispatchedAt !== undefined) {
      updateData.dispatchedAt = input.dispatchedAt ? new Date(input.dispatchedAt) : null;
    }

    if (input.markDispatched) {
      updateData.status = SalesOrderStatus.DISPATCHED;
      if (!updateData.dispatchedAt && !order.dispatchedAt) {
        updateData.dispatchedAt = new Date();
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const res = await tx.salesOrder.update({
        where: { id },
        data: updateData,
        include: {
          createdBy: { select: { id: true, name: true, email: true, role: true } },
          customer: true,
          enquiry: true,
          quotation: true,
        },
      });

      if (order.enquiryId && input.markDispatched) {
        await tx.activity.create({
          data: {
            enquiryId: order.enquiryId,
            userId: user.userId,
            type: ActivityType.STATUS_CHANGED,
            description: `Sales Order ${order.orderNumber} dispatched via ${
              input.transporterName || order.transporterName || 'Transporter'
            }${input.lrNumber || order.lrNumber ? ` (LR: ${input.lrNumber || order.lrNumber})` : ''}`,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          userId: user.userId,
          action: 'UPDATE_SALES_ORDER_DISPATCH',
          entityType: 'SalesOrder',
          entityId: id,
          metadata: {
            transporterName: res.transporterName,
            lrNumber: res.lrNumber,
            vehicleNumber: res.vehicleNumber,
            ewayBillNumber: res.ewayBillNumber,
            status: res.status,
          },
        },
      });

      return res;
    });

    return updated;
  }

  /**
   * Updates commercial payment details and recalculates remaining balance.
   */
  public async updatePaymentDetails(
    user: AuthUserPayload,
    id: string,
    input: UpdatePaymentInput,
  ) {
    const order = await this.getSalesOrderById(user, id);

    const updateData: Prisma.SalesOrderUpdateInput = {};

    if (input.paymentTerms !== undefined) {
      updateData.paymentTerms = input.paymentTerms?.trim() || null;
    }
    if (input.paymentReference !== undefined) {
      updateData.paymentReference = input.paymentReference?.trim() || null;
    }

    const totalVal = Number(order.totalAmount || 0);

    if (input.advanceAmount !== undefined) {
      const advNum = Number(input.advanceAmount) || 0;
      updateData.advanceAmount = new Prisma.Decimal(advNum.toFixed(2));
      const balNum = totalVal - advNum;
      updateData.balanceAmount = new Prisma.Decimal(balNum.toFixed(2));

      if (input.paymentStatus === undefined) {
        if (advNum >= totalVal && totalVal > 0) {
          updateData.paymentStatus = PaymentStatus.FULLY_PAID;
        } else if (advNum > 0) {
          updateData.paymentStatus = PaymentStatus.ADVANCE_RECEIVED;
        } else {
          updateData.paymentStatus = PaymentStatus.UNPAID;
        }
      }
    }

    if (input.paymentStatus !== undefined) {
      updateData.paymentStatus = input.paymentStatus;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const res = await tx.salesOrder.update({
        where: { id },
        data: updateData,
        include: {
          createdBy: { select: { id: true, name: true, email: true, role: true } },
          customer: true,
          enquiry: true,
          quotation: true,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: user.userId,
          action: 'UPDATE_SALES_ORDER_PAYMENT',
          entityType: 'SalesOrder',
          entityId: id,
          metadata: {
            paymentStatus: res.paymentStatus,
            advanceAmount: res.advanceAmount?.toString(),
            balanceAmount: res.balanceAmount?.toString(),
          },
        },
      });

      return res;
    });

    return updated;
  }
}

export const salesOrderService = new SalesOrderService();
