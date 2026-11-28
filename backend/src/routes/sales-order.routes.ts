import { Router } from 'express';
import { salesOrderController } from '../controllers/sales-order.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';

export const salesOrderRouter = Router();

// All sales order routes require authentication
salesOrderRouter.use(requireAuth);

// 1. GET /sales-orders - List sales orders with pagination, search, status filters & metrics
salesOrderRouter.get('/', (req, res, next) => {
  salesOrderController.listAll(req, res, next);
});

// 2. POST /sales-orders - Create sales order (or convert from quotation/enquiry)
salesOrderRouter.post('/', (req, res, next) => {
  salesOrderController.create(req, res, next);
});

// 3. GET /sales-orders/:id - Get single sales order by ID
salesOrderRouter.get('/:id', (req, res, next) => {
  salesOrderController.getById(req, res, next);
});

// 4. PATCH /sales-orders/:id/status - Update order lifecycle status
salesOrderRouter.patch('/:id/status', (req, res, next) => {
  salesOrderController.updateStatus(req, res, next);
});

// 5. PATCH /sales-orders/:id/dispatch - Update dispatch logistics (LR, transporter, vehicle, e-way bill)
salesOrderRouter.patch('/:id/dispatch', (req, res, next) => {
  salesOrderController.updateDispatch(req, res, next);
});

// 6. PATCH /sales-orders/:id/payment - Update payment status and advance
salesOrderRouter.patch('/:id/payment', (req, res, next) => {
  salesOrderController.updatePayment(req, res, next);
});
