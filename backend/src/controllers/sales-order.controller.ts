import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { SalesOrderStatus, PaymentStatus } from '@prisma/client';
import { salesOrderService } from '../services/sales-order.service.js';
import { UnauthorizedError, BadRequestError } from '../utils/errors.js';

export const salesOrderItemSchema = z
  .object({
    id: z.string().optional(),
    code: z.string().optional(),
    name: z.string().optional(),
    productName: z.string().optional(),
    description: z.string().trim().optional(),
    packSize: z.string().optional(),
    unit: z.string().optional(),
    hsnCode: z.string().optional(),
    quantity: z.coerce.number().positive('Quantity must be greater than 0'),
    unitPrice: z.coerce.number().nonnegative('Unit price cannot be negative'),
    taxRate: z.coerce.number().nonnegative('Tax rate cannot be negative').default(18),
    amount: z.coerce.number().nonnegative().optional(),
  })
  .transform((item) => ({
    ...item,
    description: item.description || item.productName || item.name || 'Standard Item',
  }));

export const createSalesOrderSchema = z.object({
  quotationId: z.string().trim().optional().nullable(),
  enquiryId: z.string().trim().optional().nullable(),
  customerId: z.string().trim().optional().nullable(),
  customerPoNumber: z.string().trim().optional().nullable(),
  customerPoDate: z.string().optional().nullable(),
  customerName: z.string().trim().optional().nullable(),
  customerPhone: z.string().trim().optional().nullable(),
  companyName: z.string().trim().optional().nullable(),
  billingAddress: z.string().trim().optional().nullable(),
  shippingAddress: z.string().trim().optional().nullable(),
  customerGstin: z.string().trim().optional().nullable(),
  subtotal: z.union([z.number().nonnegative(), z.string()]).optional().nullable(),
  taxAmount: z.union([z.number().nonnegative(), z.string()]).optional().nullable(),
  totalAmount: z.union([z.number().nonnegative(), z.string()]).optional().nullable(),
  advanceAmount: z.union([z.number().nonnegative(), z.string()]).optional().nullable(),
  paymentTerms: z.string().trim().optional().nullable(),
  paymentReference: z.string().trim().optional().nullable(),
  items: z.array(salesOrderItemSchema).optional().nullable(),
  transporterName: z.string().trim().optional().nullable(),
  lrNumber: z.string().trim().optional().nullable(),
  vehicleNumber: z.string().trim().optional().nullable(),
  ewayBillNumber: z.string().trim().optional().nullable(),
  expectedDeliveryDate: z.string().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
});

export const updateStatusSchema = z.object({
  status: z.nativeEnum(SalesOrderStatus, {
    message: 'Invalid sales order status',
  }),
  notes: z.string().trim().optional().nullable(),
});

export const updateDispatchSchema = z.object({
  transporterName: z.string().trim().optional().nullable(),
  lrNumber: z.string().trim().optional().nullable(),
  vehicleNumber: z.string().trim().optional().nullable(),
  ewayBillNumber: z.string().trim().optional().nullable(),
  expectedDeliveryDate: z.string().optional().nullable(),
  dispatchedAt: z.string().optional().nullable(),
  markDispatched: z.boolean().optional(),
});

export const updatePaymentSchema = z.object({
  paymentStatus: z.nativeEnum(PaymentStatus).optional(),
  advanceAmount: z.union([z.number().nonnegative(), z.string()]).optional().nullable(),
  paymentTerms: z.string().trim().optional().nullable(),
  paymentReference: z.string().trim().optional().nullable(),
});

export const listSalesOrdersSchema = z.object({
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
  status: z.nativeEnum(SalesOrderStatus).optional(),
  paymentStatus: z.nativeEnum(PaymentStatus).optional(),
  search: z.string().trim().optional(),
  customerId: z.string().trim().optional(),
  enquiryId: z.string().trim().optional(),
});

export class SalesOrderController {
  private getId(req: Request): string {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id || typeof id !== 'string' || id.trim() === '') {
      throw new BadRequestError('Valid ID parameter is required');
    }
    return id.trim();
  }

  /**
   * GET /sales-orders
   * Lists sales orders with pagination, search, and metrics.
   */
  public async listAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required');
      }

      const query = listSalesOrdersSchema.parse(req.query);
      const result = await salesOrderService.listSalesOrders(req.user, query);

      res.status(200).json({
        status: 'success',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /sales-orders/:id
   * Retrieves single sales order.
   */
  public async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required');
      }

      const id = this.getId(req);
      const order = await salesOrderService.getSalesOrderById(req.user, id);

      res.status(200).json({
        status: 'success',
        data: order,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /sales-orders
   * Creates a new sales order or converts from quotation.
   */
  public async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required');
      }

      const validated = createSalesOrderSchema.parse(req.body);
      const order = await salesOrderService.createSalesOrder(req.user, {
        quotationId: validated.quotationId ?? undefined,
        enquiryId: validated.enquiryId ?? undefined,
        customerId: validated.customerId ?? undefined,
        customerPoNumber: validated.customerPoNumber ?? undefined,
        customerPoDate: validated.customerPoDate ?? undefined,
        customerName: validated.customerName ?? undefined,
        customerPhone: validated.customerPhone ?? undefined,
        companyName: validated.companyName ?? undefined,
        billingAddress: validated.billingAddress ?? undefined,
        shippingAddress: validated.shippingAddress ?? undefined,
        customerGstin: validated.customerGstin ?? undefined,
        subtotal: validated.subtotal ?? undefined,
        taxAmount: validated.taxAmount ?? undefined,
        totalAmount: validated.totalAmount ?? undefined,
        advanceAmount: validated.advanceAmount ?? undefined,
        paymentTerms: validated.paymentTerms ?? undefined,
        paymentReference: validated.paymentReference ?? undefined,
        items: validated.items ?? undefined,
        transporterName: validated.transporterName ?? undefined,
        lrNumber: validated.lrNumber ?? undefined,
        vehicleNumber: validated.vehicleNumber ?? undefined,
        ewayBillNumber: validated.ewayBillNumber ?? undefined,
        expectedDeliveryDate: validated.expectedDeliveryDate ?? undefined,
        notes: validated.notes ?? undefined,
      });

      res.status(201).json({
        status: 'success',
        data: order,
        message: 'Sales order created successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /sales-orders/:id/status
   * Updates sales order workflow status.
   */
  public async updateStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required');
      }

      const id = this.getId(req);
      const validated = updateStatusSchema.parse(req.body);

      const order = await salesOrderService.updateSalesOrderStatus(req.user, id, {
        status: validated.status,
        notes: validated.notes ?? undefined,
      });

      res.status(200).json({
        status: 'success',
        data: order,
        message: `Order status updated to ${validated.status}`,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /sales-orders/:id/dispatch
   * Updates dispatch details (LR, transporter, vehicle, e-way bill).
   */
  public async updateDispatch(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required');
      }

      const id = this.getId(req);
      const validated = updateDispatchSchema.parse(req.body);

      const order = await salesOrderService.updateDispatchDetails(req.user, id, {
        transporterName: validated.transporterName ?? undefined,
        lrNumber: validated.lrNumber ?? undefined,
        vehicleNumber: validated.vehicleNumber ?? undefined,
        ewayBillNumber: validated.ewayBillNumber ?? undefined,
        expectedDeliveryDate: validated.expectedDeliveryDate ?? undefined,
        dispatchedAt: validated.dispatchedAt ?? undefined,
        markDispatched: validated.markDispatched ?? undefined,
      });

      res.status(200).json({
        status: 'success',
        data: order,
        message: 'Dispatch details updated successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /sales-orders/:id/payment
   * Updates payment information (advance, terms, reference).
   */
  public async updatePayment(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required');
      }

      const id = this.getId(req);
      const validated = updatePaymentSchema.parse(req.body);

      const order = await salesOrderService.updatePaymentDetails(req.user, id, {
        paymentStatus: validated.paymentStatus ?? undefined,
        advanceAmount: validated.advanceAmount ?? undefined,
        paymentTerms: validated.paymentTerms ?? undefined,
        paymentReference: validated.paymentReference ?? undefined,
      });

      res.status(200).json({
        status: 'success',
        data: order,
        message: 'Payment details updated successfully',
      });
    } catch (error) {
      next(error);
    }
  }
}

export const salesOrderController = new SalesOrderController();
