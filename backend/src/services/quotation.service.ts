import {
  Prisma,
  QuotationStatus,
  ActivityType,
  EnquiryStatus,
} from '@prisma/client';
import { prisma } from '../prisma/client.js';
import { AuthUserPayload } from '../types/auth.types.js';
import { canAccessEnquiry, buildEnquiryAccessFilter } from './enquiry.access.js';
import {
  NotFoundError,
  BadRequestError,
  ForbiddenError,
} from '../utils/errors.js';
import {
  calculateDocumentFinancials,
  TaxCalculationLineItem,
  SUPPLIER_STATE_CODE,
  SUPPLIER_STATE_NAME,
  CalculateTaxesOptions,
  TaxCalculationResult,
} from '../utils/taxCalculator.js';

export interface QuotationLineItem {
  description: string;
  hsnCode?: string | null;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  unit?: string | null;
  amount?: number;
}

export interface CreateQuotationInput {
  enquiryId?: string;
  enquiryCode?: string;
  items?: QuotationLineItem[];
  subtotal?: number | string | Prisma.Decimal | null;
  taxAmount?: number | string | Prisma.Decimal | null;
  totalAmount?: number | string | Prisma.Decimal | null;
  amount?: number | string | Prisma.Decimal | null;
  terms?: string | null;
  notes?: string | null;
  validUntil?: string | Date | null;
  customerName?: string | null;
  customerPhone?: string | null;
  companyName?: string | null;
  placeOfSupplyStateCode?: string | null;
  placeOfSupplyName?: string | null;
  documentType?: 'QUOTATION' | 'PROFORMA_INVOICE' | 'TAX_INVOICE' | null;
  billingAddress?: string | null;
  shippingAddress?: string | null;
  customerGstin?: string | null;
  applyRoundOff?: boolean;
}

export interface TransitionQuotationStatusInput {
  status: QuotationStatus;
  notes?: string | null;
  forceExpired?: boolean;
}

export interface ListQuotationsQuery {
  page?: number;
  limit?: number;
  status?: QuotationStatus;
  search?: string;
  enquiryId?: string;
}

// State transition table
const LEGAL_TRANSITIONS: Record<QuotationStatus, QuotationStatus[]> = {
  [QuotationStatus.CREATED]: [QuotationStatus.SENT],
  [QuotationStatus.SENT]: [
    QuotationStatus.VIEWED,
    QuotationStatus.ACCEPTED,
    QuotationStatus.REJECTED,
    QuotationStatus.EXPIRED,
    QuotationStatus.REVISED,
  ],
  [QuotationStatus.VIEWED]: [
    QuotationStatus.ACCEPTED,
    QuotationStatus.REJECTED,
    QuotationStatus.EXPIRED,
    QuotationStatus.REVISED,
  ],
  [QuotationStatus.REVISED]: [QuotationStatus.SENT],
  [QuotationStatus.ACCEPTED]: [],
  [QuotationStatus.REJECTED]: [],
  [QuotationStatus.EXPIRED]: [],
};

export class QuotationService {
  /**
   * List all quotations scoped by user access with pagination and filters.
   */
  public async listAllQuotations(user: AuthUserPayload, query: ListQuotationsQuery = {}) {
    const accessFilter = await buildEnquiryAccessFilter(user);

    const conditions: Prisma.QuotationWhereInput[] = [
      { enquiry: accessFilter },
    ];

    if (query.status) {
      conditions.push({ status: query.status });
    }

    if (query.enquiryId) {
      conditions.push({ enquiryId: query.enquiryId });
    }

    if (query.search && query.search.trim() !== '') {
      const term = query.search.trim();
      conditions.push({
        OR: [
          { quotationNumber: { contains: term, mode: 'insensitive' } },
          { customerName: { contains: term, mode: 'insensitive' } },
          { companyName: { contains: term, mode: 'insensitive' } },
          { customerPhone: { contains: term, mode: 'insensitive' } },
          { enquiry: { enquiryCode: { contains: term, mode: 'insensitive' } } },
          { enquiry: { companyName: { contains: term, mode: 'insensitive' } } },
        ],
      });
    }

    const where: Prisma.QuotationWhereInput = { AND: conditions };
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 10));
    const skip = (page - 1) * limit;

    const [total, quotations] = await Promise.all([
      prisma.quotation.count({ where }),
      prisma.quotation.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          createdBy: {
            select: { id: true, name: true, email: true, role: true, phone: true },
          },
          enquiry: {
            select: {
              id: true,
              enquiryCode: true,
              companyName: true,
              phone: true,
              email: true,
              status: true,
              customer: {
                select: {
                  id: true,
                  name: true,
                  companyName: true,
                  phone: true,
                  email: true,
                  location: true,
                  gstNumber: true,
                },
              },
            },
          },
        },
      }),
    ]);

    return {
      quotations,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Creates a quotation for an enquiry with status CREATED.
   * Auto-generates unique sequential quotationNumber (e.g. QT-1029).
   */
  public async createQuotation(
    user: AuthUserPayload,
    enquiryIdentifier: string,
    input: CreateQuotationInput,
  ) {
    // Resolve enquiry by ID or enquiryCode
    let targetEnquiry = await prisma.enquiry.findFirst({
      where: {
        OR: [
          { id: enquiryIdentifier },
          { enquiryCode: enquiryIdentifier.trim().toUpperCase() },
        ],
      },
      include: { customer: true },
    });

    if (!targetEnquiry && input.enquiryCode) {
      targetEnquiry = await prisma.enquiry.findUnique({
        where: { enquiryCode: input.enquiryCode.trim().toUpperCase() },
        include: { customer: true },
      });
    }

    if (!targetEnquiry) {
      throw new NotFoundError('Target enquiry not found.');
    }

    const hasAccess = await canAccessEnquiry(user, targetEnquiry.id);
    if (!hasAccess) {
      throw new ForbiddenError('You do not have access to this enquiry.');
    }

    // Generate next sequential quotationNumber (e.g. QT-1029) via recent indexed records
    const recentQuotes = await prisma.quotation.findMany({
      where: { quotationNumber: { not: null } },
      orderBy: { createdAt: 'desc' },
      take: 25,
      select: { quotationNumber: true },
    });
    let maxNum = 1000;
    for (const item of recentQuotes) {
      const match = item.quotationNumber ? item.quotationNumber.match(/QT-(\d+)/) : null;
      if (match && match[1]) {
        const n = parseInt(match[1], 10);
        if (!isNaN(n) && n > maxNum) maxNum = n;
      }
    }
    if (maxNum === 1000) {
      const count = await prisma.quotation.count();
      maxNum = 1000 + count;
    }
    const nextQuotationNumber = `QT-${maxNum + 1}`;

    const customerGstin = input.customerGstin || targetEnquiry.customer?.gstNumber || null;
    const placeOfSupplyCode = input.placeOfSupplyStateCode || (customerGstin ? customerGstin.substring(0, 2) : SUPPLIER_STATE_CODE);

    // Compute via decimal financial calculator
    const calculation = calculateDocumentFinancials({
      items: (input.items || []) as TaxCalculationLineItem[],
      placeOfSupplyStateCode: placeOfSupplyCode,
      placeOfSupplyName: input.placeOfSupplyName || SUPPLIER_STATE_NAME,
      customerGstin,
      applyRoundOff: Boolean(input.applyRoundOff),
    });

    const finalSubtotal = new Prisma.Decimal(calculation.subtotal.toFixed(2));
    const finalTaxAmount = new Prisma.Decimal(calculation.totalTax.toFixed(2));
    const finalTotalAmount = new Prisma.Decimal(calculation.grandTotal.toFixed(2));

    const customerName = input.customerName || targetEnquiry.customer?.name || targetEnquiry.companyName || '';
    const customerPhone = input.customerPhone || targetEnquiry.customer?.phone || targetEnquiry.phone || '';
    const companyName = input.companyName || targetEnquiry.companyName || targetEnquiry.customer?.companyName || '';

    // Build rich payload for items that preserves line items array AND adds document metadata
    const itemsPayload = {
      documentType: input.documentType || 'QUOTATION',
      placeOfSupply: calculation.placeOfSupply,
      placeOfSupplyStateCode: calculation.placeOfSupplyStateCode,
      isInterState: calculation.isInterState,
      isUnionTerritory: calculation.isUnionTerritory,
      cgstTotal: calculation.cgstTotal,
      sgstTotal: calculation.sgstTotal,
      utgstTotal: calculation.utgstTotal,
      igstTotal: calculation.igstTotal,
      roundOff: calculation.roundOff,
      amountInWords: calculation.amountInWords,
      taxInWords: calculation.taxInWords,
      taxSlabs: calculation.taxSlabs,
      customerGstin,
      billingAddress: input.billingAddress || targetEnquiry.customer?.location || null,
      shippingAddress: input.shippingAddress || targetEnquiry.customer?.location || null,
      lineItems: calculation.items,
      items: calculation.items, // backward-compat array
      validationWarnings: calculation.validationWarnings,
    };

    const quotation = await prisma.$transaction(async (tx) => {
      const created = await tx.quotation.create({
        data: {
          quotationNumber: nextQuotationNumber,
          enquiryId: targetEnquiry.id,
          createdById: user.userId,
          status: QuotationStatus.CREATED,
          amount: finalTotalAmount,
          subtotal: finalSubtotal,
          taxAmount: finalTaxAmount,
          totalAmount: finalTotalAmount,
          items: itemsPayload as unknown as Prisma.InputJsonValue,
          terms: input.terms?.trim() || null,
          notes: input.notes?.trim() || null,
          customerName,
          customerPhone,
          companyName,
          validUntil: input.validUntil ? new Date(input.validUntil) : null,
        },
        include: {
          createdBy: {
            select: { id: true, name: true, email: true, role: true, phone: true },
          },
          enquiry: {
            select: {
              id: true,
              enquiryCode: true,
              companyName: true,
              phone: true,
              customer: true,
            },
          },
        },
      });

      // Record Activity
      await tx.activity.create({
        data: {
          enquiryId: targetEnquiry.id,
          userId: user.userId,
          type: ActivityType.REMARK_ADDED,
          description: `Generated Quotation ${nextQuotationNumber} for ₹${finalTotalAmount.toString()}`,
        },
      });

      return created;
    });

    return quotation;
  }

  /**
   * Marks a quotation as sent via WhatsApp, updates parent enquiry status and adds activity logs.
   */
  public async markQuotationSentViaWhatsApp(
    user: AuthUserPayload,
    quotationId: string,
  ) {
    const quotation = await prisma.quotation.findUnique({
      where: { id: quotationId },
      include: {
        enquiry: true,
        createdBy: {
          select: { id: true, name: true, email: true, phone: true },
        },
      },
    });

    if (!quotation) {
      throw new NotFoundError('Quotation not found');
    }

    const hasAccess = await canAccessEnquiry(user, quotation.enquiryId);
    if (!hasAccess) {
      throw new ForbiddenError('You do not have permission to update this quotation');
    }

    const now = new Date();
    return await prisma.$transaction(async (tx) => {
      const updated = await tx.quotation.update({
        where: { id: quotationId },
        data: {
          status: QuotationStatus.SENT,
          sentAt: now,
        },
        include: {
          createdBy: { select: { id: true, name: true, email: true, role: true, phone: true } },
          enquiry: {
            select: { id: true, enquiryCode: true, customerId: true, companyName: true, phone: true },
          },
        },
      });

      // Auto-update parent enquiry status if prior to quotation sent
      const priorStatuses: EnquiryStatus[] = [
        EnquiryStatus.NEW,
        EnquiryStatus.ASSIGNED,
        EnquiryStatus.CONTACTED,
        EnquiryStatus.FOLLOW_UP_REQUIRED,
      ];
      if (priorStatuses.includes(quotation.enquiry.status)) {
        await tx.enquiry.update({
          where: { id: quotation.enquiryId },
          data: {
            status: EnquiryStatus.QUOTATION_SENT,
            lastContactedAt: now,
          },
        });

        await tx.statusHistory.create({
          data: {
            enquiryId: quotation.enquiryId,
            changedById: user.userId,
            oldStatus: quotation.enquiry.status,
            newStatus: EnquiryStatus.QUOTATION_SENT,
            reason: `Quotation ${quotation.quotationNumber || ''} dispatched via WhatsApp`,
          },
        });
      }

      // Log Activity on Enquiry
      const amountStr = quotation.totalAmount
        ? quotation.totalAmount.toString()
        : quotation.amount?.toString() || '0';

      await tx.activity.create({
        data: {
          enquiryId: quotation.enquiryId,
          userId: user.userId,
          type: ActivityType.WHATSAPP,
          description: `Dispatched Quotation ${quotation.quotationNumber || ''} (₹${amountStr}) to ${quotation.customerPhone || quotation.enquiry.phone} via WhatsApp.`,
        },
      });

      return updated;
    });
  }

  /**
   * Transitions quotation status according to legal state transitions.
   * CREATED -> SENT -> VIEWED -> ACCEPTED/REJECTED/EXPIRED/REVISED
   * REVISED -> SENT
   */
  public async transitionStatus(
    user: AuthUserPayload,
    quotationId: string,
    input: TransitionQuotationStatusInput,
  ) {
    const quotation = await prisma.quotation.findUnique({
      where: { id: quotationId },
    });

    if (!quotation) {
      throw new NotFoundError('Quotation not found');
    }

    // Access check based on parent enquiry
    const hasAccess = await canAccessEnquiry(user, quotation.enquiryId);
    if (!hasAccess) {
      throw new NotFoundError('Quotation not found');
    }

    const currentStatus = quotation.status;
    const nextStatus = input.status;

    // Phase 6: Block status transition to ACCEPTED if quotation has expired
    if (nextStatus === QuotationStatus.ACCEPTED) {
      const now = new Date();
      if (quotation.validUntil && new Date(quotation.validUntil) < now && !input.forceExpired) {
        throw new BadRequestError(
          `This quotation expired on ${new Date(quotation.validUntil).toLocaleDateString('en-IN')}. Please create a revision or extend validity before accepting.`
        );
      }
    }

    const allowedNext = LEGAL_TRANSITIONS[currentStatus] || [];
    if (!allowedNext.includes(nextStatus)) {
      throw new BadRequestError(
        `Invalid quotation status transition from ${currentStatus} to ${nextStatus}. Allowed next states: [${allowedNext.join(', ')}]`,
      );
    }

    const updateData: Prisma.QuotationUpdateInput = {
      status: nextStatus,
    };

    if (input.notes !== undefined) {
      updateData.notes = input.notes ? input.notes.trim() : null;
    }

    const now = new Date();

    if (nextStatus === QuotationStatus.SENT) {
      updateData.sentAt = now;
    } else if (
      nextStatus === QuotationStatus.ACCEPTED ||
      nextStatus === QuotationStatus.REJECTED
    ) {
      updateData.respondedAt = now;
    }

    // Perform quotation update and optional activity record in transaction
    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.quotation.update({
        where: { id: quotationId },
        data: updateData,
        include: {
          createdBy: { select: { id: true, name: true, email: true, role: true, phone: true } },
          enquiry: {
            select: { id: true, enquiryCode: true, companyName: true },
          },
        },
      });

      if (nextStatus === QuotationStatus.SENT) {
        await tx.activity.create({
          data: {
            enquiryId: quotation.enquiryId,
            userId: user.userId,
            type: ActivityType.QUOTATION_SENT,
            description: `Quotation ${quotation.quotationNumber || ''} sent (Amount: ₹${quotation.totalAmount ? quotation.totalAmount.toString() : (quotation.amount?.toString() || 'N/A')})`,
          },
        });
      }

      return result;
    });

    return updated;
  }

  /**
   * Lists quotations for a specific enquiry.
   * Access: Caller must have access to parent enquiry.
   */
  public async listQuotationsByEnquiry(user: AuthUserPayload, enquiryId: string) {
    const hasAccess = await canAccessEnquiry(user, enquiryId);
    if (!hasAccess) {
      throw new NotFoundError('Enquiry not found');
    }

    const quotations = await prisma.quotation.findMany({
      where: { enquiryId },
      include: {
        createdBy: {
          select: { id: true, name: true, email: true, role: true, phone: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return quotations;
  }

  /**
   * Retrieves a single quotation by ID.
   */
  public async getQuotationById(user: AuthUserPayload, quotationId: string) {
    const quotation = await prisma.quotation.findUnique({
      where: { id: quotationId },
      include: {
        createdBy: {
          select: { id: true, name: true, email: true, role: true, phone: true },
        },
        enquiry: {
          include: {
            customer: true,
            assignedTo: {
              select: { id: true, name: true, email: true, role: true, phone: true },
            },
          },
        },
      },
    });

    if (!quotation) {
      throw new NotFoundError('Quotation not found');
    }

    const hasAccess = await canAccessEnquiry(user, quotation.enquiryId);
    if (!hasAccess) {
      throw new NotFoundError('Quotation not found');
    }

    return quotation;
  }

  /**
   * Retrieves a single quotation for public client view without requiring internal auth.
   */
  public async getPublicQuotation(identifier: string) {
    const cleanId = identifier.trim();

    // Anti-scraping protection: strictly disallow sequential quotationNumber enumeration (QT-XXXX).
    // Public view is strictly secured by unique non-sequential entity ID (CUID).
    if (cleanId.toUpperCase().startsWith('QT-')) {
      throw new NotFoundError('Quotation not found');
    }

    const quotation = await prisma.quotation.findUnique({
      where: { id: cleanId },
      include: {
        createdBy: {
          select: { id: true, name: true, email: true, role: true, phone: true },
        },
        enquiry: {
          include: {
            customer: true,
            assignedTo: {
              select: { id: true, name: true, email: true, role: true, phone: true },
            },
          },
        },
      },
    });

    if (!quotation) {
      throw new NotFoundError('Quotation not found');
    }

    return quotation;
  }

  /**
   * Creates a formal revision of an existing quotation (e.g. QT-1036 -> QT-1036-R1).
   * Preserves historical records by marking original as REVISED and maintaining revision trail.
   */
  public async createRevision(
    user: AuthUserPayload,
    quotationId: string,
    input: Partial<CreateQuotationInput>,
  ) {
    const original = await prisma.quotation.findUnique({
      where: { id: quotationId },
      include: {
        enquiry: {
          include: { customer: true },
        },
      },
    });

    if (!original) {
      throw new NotFoundError('Original quotation not found');
    }

    const hasAccess = await canAccessEnquiry(user, original.enquiryId);
    if (!hasAccess) {
      throw new ForbiddenError('You do not have access to revise this quotation');
    }

    // Determine base quotation number (strip any existing -R\d+)
    const baseNumber = original.quotationNumber
      ? original.quotationNumber.replace(/-R\d+$/, '')
      : `QT-${Date.now()}`;

    // Find all revisions for this baseNumber
    const existingRevisions = await prisma.quotation.findMany({
      where: {
        quotationNumber: {
          startsWith: baseNumber,
        },
      },
      select: { quotationNumber: true },
    });

    let highestRev = 0;
    for (const q of existingRevisions) {
      if (!q.quotationNumber) continue;
      const match = q.quotationNumber.match(new RegExp(`^${baseNumber}-R(\\d+)$`));
      if (match && match[1]) {
        const revNum = parseInt(match[1], 10);
        if (!isNaN(revNum) && revNum > highestRev) highestRev = revNum;
      }
    }

    const nextQuotationNumber = `${baseNumber}-R${highestRev + 1}`;

    // Extract original items payload if not provided
    const origJson = original.items as Record<string, unknown> | null;
    const origLineItems = (
      origJson?.items ||
      origJson?.lineItems ||
      (Array.isArray(origJson) ? origJson : [])
    ) as QuotationLineItem[];

    const lineItemsToUse = input.items && input.items.length > 0 ? input.items : origLineItems;
    const customerGstin = input.customerGstin || (origJson?.customerGstin as string) || original.enquiry.customer?.gstNumber || null;
    const placeOfSupplyCode = input.placeOfSupplyStateCode ||
      (origJson?.placeOfSupplyStateCode as string) ||
      (customerGstin ? customerGstin.substring(0, 2) : SUPPLIER_STATE_CODE);

    const calculation = calculateDocumentFinancials({
      items: lineItemsToUse as TaxCalculationLineItem[],
      placeOfSupplyStateCode: placeOfSupplyCode,
      placeOfSupplyName: input.placeOfSupplyName || (origJson?.placeOfSupply as string) || SUPPLIER_STATE_NAME,
      customerGstin,
      applyRoundOff: input.applyRoundOff !== undefined ? Boolean(input.applyRoundOff) : Boolean(origJson?.roundOff),
    });

    const finalSubtotal = new Prisma.Decimal(calculation.subtotal.toFixed(2));
    const finalTaxAmount = new Prisma.Decimal(calculation.totalTax.toFixed(2));
    const finalTotalAmount = new Prisma.Decimal(calculation.grandTotal.toFixed(2));

    const customerName = input.customerName || original.customerName || original.enquiry.customer?.name || '';
    const customerPhone = input.customerPhone || original.customerPhone || original.enquiry.phone || '';
    const companyName = input.companyName || original.companyName || original.enquiry.companyName || '';

    const itemsPayload = {
      documentType: input.documentType || (origJson?.documentType as string) || 'QUOTATION',
      placeOfSupply: calculation.placeOfSupply,
      placeOfSupplyStateCode: calculation.placeOfSupplyStateCode,
      isInterState: calculation.isInterState,
      isUnionTerritory: calculation.isUnionTerritory,
      cgstTotal: calculation.cgstTotal,
      sgstTotal: calculation.sgstTotal,
      utgstTotal: calculation.utgstTotal,
      igstTotal: calculation.igstTotal,
      roundOff: calculation.roundOff,
      amountInWords: calculation.amountInWords,
      taxInWords: calculation.taxInWords,
      taxSlabs: calculation.taxSlabs,
      customerGstin,
      billingAddress: input.billingAddress || (origJson?.billingAddress as string) || original.enquiry.customer?.location || null,
      shippingAddress: input.shippingAddress || (origJson?.shippingAddress as string) || original.enquiry.customer?.location || null,
      lineItems: calculation.items,
      items: calculation.items,
      validationWarnings: calculation.validationWarnings,
      revisedFrom: original.quotationNumber,
      revisedFromId: original.id,
    };

    const newQuotation = await prisma.$transaction(async (tx) => {
      // Mark original as REVISED if not already revised
      if (original.status !== QuotationStatus.REVISED) {
        await tx.quotation.update({
          where: { id: original.id },
          data: { status: QuotationStatus.REVISED },
        });
      }

      const created = await tx.quotation.create({
        data: {
          quotationNumber: nextQuotationNumber,
          enquiryId: original.enquiryId,
          createdById: user.userId,
          status: QuotationStatus.CREATED,
          amount: finalTotalAmount,
          subtotal: finalSubtotal,
          taxAmount: finalTaxAmount,
          totalAmount: finalTotalAmount,
          items: itemsPayload as unknown as Prisma.InputJsonValue,
          terms: input.terms !== undefined ? (input.terms?.trim() || null) : original.terms,
          notes: input.notes !== undefined ? (input.notes?.trim() || null) : original.notes,
          customerName,
          customerPhone,
          companyName,
          validUntil: input.validUntil ? new Date(input.validUntil) : original.validUntil,
        },
        include: {
          createdBy: {
            select: { id: true, name: true, email: true, role: true, phone: true },
          },
          enquiry: {
            select: {
              id: true,
              enquiryCode: true,
              companyName: true,
              phone: true,
              customer: true,
            },
          },
        },
      });

      // Record Activity
      await tx.activity.create({
        data: {
          enquiryId: original.enquiryId,
          userId: user.userId,
          type: ActivityType.REMARK_ADDED,
          description: `Created revision ${nextQuotationNumber} of quotation ${original.quotationNumber || ''} for ₹${finalTotalAmount.toString()}`,
        },
      });

      return created;
    });

    return newQuotation;
  }

  /**
   * Helper calculation method for client-side live recalculation & validation.
   */
  public calculateFinancials(options: CalculateTaxesOptions): TaxCalculationResult {
    return calculateDocumentFinancials(options);
  }
}

export const quotationService = new QuotationService();
