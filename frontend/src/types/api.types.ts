export type Role = 'ADMIN' | 'MANAGER' | 'EMPLOYEE';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  phone?: string | null;
}

export interface AuthResponseData {
  accessToken: string;
  user: User;
}

export type EnquiryStatus =
  | 'NEW'
  | 'ASSIGNED'
  | 'CONTACTED'
  | 'FOLLOW_UP_REQUIRED'
  | 'QUOTATION_SENT'
  | 'NEGOTIATION'
  | 'CONVERTED'
  | 'LOST'
  | 'ON_HOLD';

export interface RecentlyContactedCustomer {
  customerId: string;
  customerName: string;
  companyName: string | null;
  phone: string;
  email?: string;
  lastContactedAt: string;
  enquiryId?: string;
  latestEnquiryId?: string;
  product: string | null;
}

export interface DashboardMeData {
  countsByStatus: Record<EnquiryStatus, number>;
  followups: {
    dueToday: number;
    overdue: number;
  };
  quotationsPendingResponse: number;
  performanceThisMonth: {
    converted: number;
    lost: number;
  };
  recentlyContactedCustomers: RecentlyContactedCustomer[];
}

export interface SubordinateMetrics {
  user: User;
  countsByStatus?: Record<EnquiryStatus, number>;
  statusCounts?: Record<EnquiryStatus, number>;
  followups: {
    dueToday: number;
    overdue: number;
  };
  quotationsPendingResponse: number;
  assignedCount: number;
  assignedThisMonth?: number;
  contactedCount: number;
  overdueCount?: number;
  convertedThisMonth: number;
  lostThisMonth?: number;
  conversionRateThisMonth: number;
}

export interface SearchResultItem {
  id: string;
  type: 'CUSTOMER' | 'ENQUIRY';
  title: string;
  subtitle: string | null;
  phone?: string | null;
  email?: string | null;
  score: number;
  createdAt: string;
  metadata?: Record<string, unknown>;
}

export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export type FollowupFrequency = 'ONE_TIME' | 'DAILY' | 'WEEKLY' | 'MONTHLY';

export type FollowupStatus = 'PENDING' | 'COMPLETED' | 'OVERDUE' | 'CANCELLED';

export type ActivityType =
  | 'ENQUIRY_CREATED'
  | 'STATUS_CHANGED'
  | 'FOLLOWUP_SCHEDULED'
  | 'FOLLOWUP_COMPLETED'
  | 'FOLLOWUP_OVERDUE'
  | 'QUOTATION_SENT'
  | 'ATTACHMENT_UPLOADED'
  | 'ASSIGNED';

export type QuotationStatus =
  | 'CREATED'
  | 'SENT'
  | 'VIEWED'
  | 'REVISED'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'EXPIRED';

export interface Customer {
  id: string;
  name: string;
  companyName: string | null;
  phone: string;
  email: string | null;
  location: string | null;
  gstNumber?: string | null;
  notes: string | null;
  assignedToId?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface Activity {
  id: string;
  enquiryId: string;
  userId: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: Role;
  };
  type: ActivityType;
  description: string | null;
  previousStatus: EnquiryStatus | null;
  newStatus: EnquiryStatus | null;
  nextFollowupAt: string | null;
  createdAt: string;
}

export interface StatusHistory {
  id: string;
  enquiryId: string;
  oldStatus: EnquiryStatus;
  newStatus: EnquiryStatus;
  changedById: string;
  changedBy: {
    id: string;
    name: string;
    email: string;
    role: Role;
  };
  reason: string | null;
  createdAt: string;
}

export interface QuotationLineItem {
  description: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  amount?: number;
  hsn?: string;
  hsnCode?: string;
  unit?: string;
  taxableValue?: number;
  cgstRate?: number;
  cgstAmount?: number;
  sgstRate?: number;
  sgstAmount?: number;
  utgstRate?: number;
  utgstAmount?: number;
  igstRate?: number;
  igstAmount?: number;
}

export interface Quotation {
  id: string;
  quotationNumber?: string | null;
  enquiryId: string;
  createdById: string;
  createdBy?: {
    id: string;
    name: string;
    email: string;
    role?: Role;
    phone?: string | null;
  };
  status: QuotationStatus;
  amount: number | string | null;
  subtotal?: number | string | null;
  taxAmount?: number | string | null;
  totalAmount?: number | string | null;
  items?: QuotationLineItem[] | null;
  terms?: string | null;
  notes?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  companyName?: string | null;
  validUntil?: string | null;
  sentAt: string | null;
  respondedAt: string | null;
  createdAt: string;
  updatedAt: string;
  enquiry?: {
    id: string;
    enquiryCode?: string | null;
    companyName?: string | null;
    phone?: string;
    email?: string | null;
    status?: EnquiryStatus;
    customer?: Customer;
  };
}

export interface Attachment {
  id: string;
  enquiryId: string | null;
  customerId: string | null;
  uploadedById: string;
  uploadedBy?: {
    id: string;
    name: string;
    email: string;
    role?: Role;
  };
  fileName: string;
  fileType: string;
  fileSize: number;
  createdAt: string;
}

export interface Followup {
  id: string;
  enquiryId: string | null;
  customerId: string | null;
  assignedToId: string;
  assignedTo?: {
    id: string;
    name: string;
    email: string;
    role: Role;
  };
  enquiry?: {
    id: string;
    product?: string | null;
    companyName?: string | null;
    assignedToId?: string | null;
  } | null;
  customer?: {
    id: string;
    name: string;
    companyName?: string | null;
    phone?: string;
  } | null;
  dueAt: string;
  status: FollowupStatus;
  purpose: string | null;
  frequency: FollowupFrequency;
  completedAt: string | null;
  createdAt: string;
}

export interface Enquiry {
  id: string;
  enquiryCode?: string | null;
  customerId: string;
  customer: Customer;
  companyName: string | null;
  phone: string;
  email: string | null;
  location: string | null;
  gstNumber?: string | null;
  source: string | null;
  product: string | null;
  assignedToId: string | null;
  assignedTo: {
    id: string;
    name: string;
    email: string;
    role: Role;
  } | null;
  createdById: string;
  createdBy: {
    id: string;
    name: string;
    email: string;
    role: Role;
  };
  status: EnquiryStatus;
  priority: Priority;
  expectedValue: number | string | null;
  nextFollowupAt: string | null;
  lastContactedAt: string | null;
  remarks: string | null;
  createdAt: string;
  updatedAt: string;
  allowEmployeeReassignment?: boolean;
  activities?: Activity[];
  statusHistory?: StatusHistory[];
  quotations?: Quotation[];
  attachments?: Attachment[];
  followups?: Followup[];
}

export interface EnquiriesPaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface EnquiryListResponse {
  enquiries: Enquiry[];
  meta: EnquiriesPaginationMeta;
}

export interface EnquiriesQueryParams {
  page?: number;
  limit?: number;
  status?: EnquiryStatus;
  priority?: Priority;
  assignedToId?: string;
  customerId?: string;
  search?: string;
}

export interface CreateEnquiryPayload {
  customerId?: string;
  customer?: {
    name: string;
    phone: string;
    email?: string | null;
    companyName?: string | null;
    location?: string | null;
    gstNumber?: string | null;
    notes?: string | null;
  };
  companyName?: string;
  phone: string;
  email?: string;
  location?: string;
  gstNumber?: string;
  source?: string;
  product?: string;
  priority?: Priority;
  expectedValue?: number | string;
  remarks?: string;
  assignedToId?: string;
}

export interface UpdateEnquiryPayload {
  phone?: string;
  email?: string | null;
  location?: string | null;
  gstNumber?: string | null;
  source?: string | null;
  product?: string | null;
  priority?: Priority;
  expectedValue?: number | string | null;
  remarks?: string | null;
}

export interface ChangeStatusPayload {
  newStatus: EnquiryStatus;
  reason?: string;
}

export interface CreateFollowupPayload {
  enquiryId?: string;
  customerId?: string;
  dueAt: string;
  purpose?: string;
  frequency?: FollowupFrequency;
  assignedToId?: string;
}

export interface CreateQuotationPayload {
  enquiryId?: string;
  enquiryCode?: string;
  items?: QuotationLineItem[];
  subtotal?: number | string | null;
  taxAmount?: number | string | null;
  totalAmount?: number | string | null;
  amount?: number | string | null;
  terms?: string | null;
  notes?: string | null;
  validUntil?: string | null;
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

export interface QuotationsQueryParams {
  page?: number;
  limit?: number;
  status?: QuotationStatus;
  search?: string;
  enquiryId?: string;
}

export interface QuotationListResponse {
  quotations: Quotation[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface TransitionQuotationPayload {
  status: QuotationStatus;
  notes?: string | null;
}

export interface UploadAttachmentPayload {
  file: File;
  enquiryId?: string;
  customerId?: string;
  onProgress?: (percent: number) => void;
}

export interface DownloadAttachmentResponse {
  downloadUrl: string;
  expiresIn: number;
  fileName: string;
  fileType: string;
  fileSize: number;
}

export interface UserPerformanceMetrics {
  user: {
    id: string;
    name: string;
    email: string;
    role: Role;
  };
  enquiriesAssigned: number;
  contacted: number;
  followupsCompleted: number;
  followupsMissed: number;
  quotationsSent: number;
  converted: number;
  lost: number;
  conversionRate: number;
  avgTimeToFirstContactHours: number | null;
  avgTimeToConversionHours: number | null;
}

export interface PerformanceReportQueryParams {
  startDate?: string;
  endDate?: string;
  userId?: string;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  supervisorId: string | null;
  supervisor: {
    id: string;
    name: string;
    email: string;
    role: Role;
  } | null;
  failedLoginCount?: number;
  lockedUntil?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateUserPayload {
  name: string;
  email: string;
  password: string;
  role: Role;
  supervisorId?: string | null;
}

export interface ListUsersQueryParams {
  role?: Role;
  isActive?: boolean;
}

export interface UserProfileData {
  user: {
    id: string;
    name: string;
    email: string;
    role: Role;
    isActive: boolean;
    supervisorId: string | null;
    supervisor: {
      id: string;
      name: string;
      email: string;
      role: Role;
    } | null;
    createdAt: string;
  };
  countsByStatus: Record<EnquiryStatus, number>;
  followups: {
    dueToday: number;
    overdue: number;
  };
  quotationsPendingResponse: number;
  assignedCount: number;
  assignedThisMonth?: number;
  contactedCount: number;
  overdueCount?: number;
  convertedThisMonth: number;
  lostThisMonth: number;
  conversionRateThisMonth: number;
  performanceThisMonth: {
    converted: number;
    lost: number;
    conversionRate: number;
  };
  team?: SubordinateMetrics[];
}

export interface AppNotification {
  id: string;
  userId: string;
  type: string;
  message: string;
  relatedEnquiryId: string | null;
  read: boolean;
  createdAt: string;
}

export interface NotificationsListResponse {
  notifications: AppNotification[];
  meta: {
    total: number;
    unreadCount: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface NotificationsQueryParams {
  page?: number;
  limit?: number;
  unreadOnly?: boolean;
}

export interface ImportRowError {
  row: number;
  reason: string;
}

export interface ImportEnquiriesResult {
  totalRows: number;
  imported: number;
  skipped: number;
  errors: ImportRowError[];
}

export interface SystemSettings {
  id: string;
  allowEmployeeReassignment: boolean;
  updatedAt: string;
}

export interface GstLookupData {
  success: boolean;
  configured: boolean;
  gstin: string;
  legalName?: string;
  tradeName?: string;
  status?: string;
  constitution?: string;
  pan?: string;
  state?: string;
  fullAddress?: string;
  registrationDate?: string;
  message?: string;
}

// Product & Price List Module Types
export interface Product {
  id: string;
  code: string;
  name: string;
  brand: string | null;
  category: string | null;
  subCategory?: string | null;
  department?: string | null;
  description: string | null;
  packSize: string | null;
  unit: string;
  hsnCode: string | null;
  taxRate: number;
  unitPrice: number;
  mrp: number | null;
  purchasePrice: number | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductListResponse {
  products: Product[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  brands: { name: string; count: number }[];
  categories: { name: string; count: number }[];
}

export interface ProductsQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  brand?: string;
  category?: string;
  isActive?: boolean;
}

export interface CreateProductPayload {
  code: string;
  name: string;
  brand?: string;
  category?: string;
  subCategory?: string;
  department?: string;
  description?: string;
  packSize?: string;
  unit?: string;
  hsnCode?: string;
  taxRate?: number;
  unitPrice: number;
  mrp?: number;
  purchasePrice?: number;
  isActive?: boolean;
}

export interface UpdateProductPayload {
  name?: string;
  brand?: string;
  category?: string;
  subCategory?: string;
  department?: string;
  description?: string;
  packSize?: string;
  unit?: string;
  hsnCode?: string;
  taxRate?: number;
  unitPrice?: number;
  mrp?: number;
  purchasePrice?: number;
  isActive?: boolean;
}

export interface BulkProductUpsertResult {
  totalProcessed: number;
  created: number;
  updated: number;
  errors: { row: number; reason: string }[];
}

export type SalesOrderStatus =
  | 'DRAFT'
  | 'CONFIRMED'
  | 'IN_PACKING'
  | 'PARTIALLY_DISPATCHED'
  | 'DISPATCHED'
  | 'DELIVERED'
  | 'CANCELLED';

export type PaymentStatus =
  | 'UNPAID'
  | 'ADVANCE_RECEIVED'
  | 'PARTIALLY_PAID'
  | 'FULLY_PAID';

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

export interface SalesOrder {
  id: string;
  orderNumber?: string | null;
  enquiryId?: string | null;
  quotationId?: string | null;
  customerId: string;
  createdById: string;
  createdBy?: {
    id: string;
    name: string;
    email: string;
    role?: Role;
    phone?: string | null;
  };
  customer?: Customer;
  enquiry?: {
    id: string;
    enquiryCode?: string | null;
    companyName?: string | null;
    phone?: string;
    email?: string | null;
    status?: EnquiryStatus;
    quotations?: Quotation[];
  };
  quotation?: (Quotation | {
    id: string;
    quotationNumber?: string | null;
    status?: QuotationStatus;
    totalAmount?: number | string | null;
  }) | null;
  status: SalesOrderStatus;
  paymentStatus: PaymentStatus;
  customerPoNumber?: string | null;
  customerPoDate?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  companyName?: string | null;
  billingAddress?: string | null;
  shippingAddress?: string | null;
  customerGstin?: string | null;
  subtotal?: number | string | null;
  taxAmount?: number | string | null;
  totalAmount?: number | string | null;
  advanceAmount?: number | string | null;
  balanceAmount?: number | string | null;
  paymentTerms?: string | null;
  paymentReference?: string | null;
  items?: SalesOrderLineItem[] | null;
  transporterName?: string | null;
  lrNumber?: string | null;
  vehicleNumber?: string | null;
  ewayBillNumber?: string | null;
  expectedDeliveryDate?: string | null;
  dispatchedAt?: string | null;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSalesOrderPayload {
  quotationId?: string | null;
  enquiryId?: string | null;
  customerId?: string | null;
  customerPoNumber?: string | null;
  customerPoDate?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  companyName?: string | null;
  billingAddress?: string | null;
  shippingAddress?: string | null;
  customerGstin?: string | null;
  subtotal?: number | string | null;
  taxAmount?: number | string | null;
  totalAmount?: number | string | null;
  advanceAmount?: number | string | null;
  paymentTerms?: string | null;
  paymentReference?: string | null;
  items?: SalesOrderLineItem[] | null;
  transporterName?: string | null;
  lrNumber?: string | null;
  vehicleNumber?: string | null;
  ewayBillNumber?: string | null;
  expectedDeliveryDate?: string | null;
  notes?: string | null;
}

export interface UpdateSalesOrderStatusPayload {
  status: SalesOrderStatus;
  notes?: string | null;
}

export interface UpdateDispatchPayload {
  transporterName?: string | null;
  lrNumber?: string | null;
  vehicleNumber?: string | null;
  ewayBillNumber?: string | null;
  expectedDeliveryDate?: string | null;
  dispatchedAt?: string | null;
  markDispatched?: boolean;
}

export interface UpdateSalesOrderPaymentPayload {
  paymentStatus?: PaymentStatus;
  advanceAmount?: number | string | null;
  paymentTerms?: string | null;
  paymentReference?: string | null;
}

export interface SalesOrdersQueryParams {
  page?: number;
  limit?: number;
  status?: SalesOrderStatus;
  paymentStatus?: PaymentStatus;
  search?: string;
  customerId?: string;
  enquiryId?: string;
}

export interface SalesOrderMetrics {
  totalOrderCount: number;
  grandTotalValue: number;
  statusCounts: Record<string, { count: number; totalValue: number }>;
}

export interface SalesOrderListResponse {
  data: SalesOrder[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  metrics: SalesOrderMetrics;
}



