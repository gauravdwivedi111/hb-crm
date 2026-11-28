import {
  AuthResponseData,
  DashboardMeData,
  User,
  Role,
  Enquiry,
  EnquiryListResponse,
  EnquiriesQueryParams,
  CreateEnquiryPayload,
  UpdateEnquiryPayload,
  ChangeStatusPayload,
  CreateFollowupPayload,
  Followup,
  FollowupStatus,
  SubordinateMetrics,
  Quotation,
  QuotationLineItem,
  Attachment,
  CreateQuotationPayload,
  TransitionQuotationPayload,
  UploadAttachmentPayload,
  DownloadAttachmentResponse,
  UserPerformanceMetrics,
  PerformanceReportQueryParams,
  SearchResultItem,
  AdminUser,
  CreateUserPayload,
  ListUsersQueryParams,
  UserProfileData,
  AppNotification,
  NotificationsListResponse,
  NotificationsQueryParams,
  ImportEnquiriesResult,
  SystemSettings,
  GstLookupData,
  QuotationsQueryParams,
  QuotationListResponse,
  Product,
  ProductListResponse,
  ProductsQueryParams,
  CreateProductPayload,
  UpdateProductPayload,
  BulkProductUpsertResult,
  SalesOrder,
  SalesOrderListResponse,
  SalesOrdersQueryParams,
  CreateSalesOrderPayload,
  UpdateSalesOrderStatusPayload,
  UpdateDispatchPayload,
  UpdateSalesOrderPaymentPayload,
} from '../types/api.types';

const API_BASE_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? 'https://hb-crm-api.onrender.com' : 'http://localhost:5001');

// In-memory access token storage (never localStorage or sessionStorage)
let inMemoryAccessToken: string | null = null;

export const setAccessToken = (token: string | null): void => {
  inMemoryAccessToken = token;
};

export const getAccessToken = (): string | null => inMemoryAccessToken;

// Synchronization callbacks for React AuthContext
type TokenUpdateCallback = (token: string | null, user?: User) => void;
type AuthFailureCallback = () => void;

let onTokenUpdate: TokenUpdateCallback | null = null;
let onAuthFailure: AuthFailureCallback | null = null;

export const registerAuthCallbacks = (
  tokenCallback: TokenUpdateCallback | null,
  failureCallback: AuthFailureCallback | null,
): void => {
  onTokenUpdate = tokenCallback;
  onAuthFailure = failureCallback;
};

interface ApiResponse<T> {
  status: 'success' | 'error';
  data: T;
  message?: string;
  errors?: Array<{ field?: string; message: string }>;
}

interface RequestConfig extends RequestInit {
  _retry?: boolean;
}

// In-flight refresh promise to deduplicate concurrent 401 retries
let activeRefreshPromise: Promise<AuthResponseData> | null = null;

export async function request<T>(endpoint: string, options: RequestConfig = {}): Promise<T> {
  const headers = new Headers(options.headers || {});

  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  // Attach in-memory access token if present
  if (inMemoryAccessToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${inMemoryAccessToken}`);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
      credentials: 'include', // Sends httpOnly refresh token cookie
    });
  } catch (networkErr) {
    throw new Error(
      `Network connection failed: ${networkErr instanceof Error ? networkErr.message : String(networkErr)}`,
    );
  }

  // Handle 401: attempt token refresh once, then retry
  const isAuthEndpoint = endpoint.startsWith('/auth/login') || endpoint.startsWith('/auth/refresh');
  if (response.status === 401 && !options._retry && !isAuthEndpoint) {
    options._retry = true;

    try {
      if (!activeRefreshPromise) {
        activeRefreshPromise = (async (): Promise<AuthResponseData> => {
          const refreshRes = await fetch(`${API_BASE_URL}/auth/refresh`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
          });

          if (!refreshRes.ok) {
            throw new Error(`Token refresh failed with status ${refreshRes.status}`);
          }

          const refreshJson = (await refreshRes.json()) as ApiResponse<AuthResponseData>;
          if (refreshJson.status !== 'success' || !refreshJson.data?.accessToken) {
            throw new Error(refreshJson.message || 'Failed to refresh authentication session');
          }

          return refreshJson.data;
        })().finally(() => {
          activeRefreshPromise = null;
        });
      }

      const refreshedAuth = await activeRefreshPromise;
      setAccessToken(refreshedAuth.accessToken);

      if (onTokenUpdate) {
        onTokenUpdate(refreshedAuth.accessToken, refreshedAuth.user);
      }

      // Retry original request with the fresh token
      headers.set('Authorization', `Bearer ${refreshedAuth.accessToken}`);
      const retryRes = await fetch(`${API_BASE_URL}${endpoint}`, {
        ...options,
        headers,
        credentials: 'include',
      });

      const retryJson = (await retryRes.json()) as ApiResponse<T>;
      if (!retryRes.ok || retryJson.status === 'error') {
        throw new Error(retryJson.message || `Request failed with status ${retryRes.status}`);
      }

      return retryJson.data;
    } catch (refreshError) {
      // Refresh failed or revoked: clear in-memory token, invoke failure callback, and redirect
      setAccessToken(null);
      if (onAuthFailure) {
        onAuthFailure();
      }
      if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
      throw refreshError;
    }
  }

  const responseJson = (await response.json()) as ApiResponse<T>;

  if (!response.ok || responseJson.status === 'error') {
    let msg = responseJson.message || `Request failed with status ${response.status}`;
    if (responseJson.errors && Array.isArray(responseJson.errors) && responseJson.errors.length > 0) {
      const details = responseJson.errors
        .map((e) => (e.field ? `${e.field}: ${e.message}` : e.message))
        .join(', ');
      msg = `${msg} (${details})`;
    }
    throw new Error(msg);
  }

  return responseJson.data;
}

export const api = {
  // Authentication methods
  auth: {
    async login(email: string, password: string): Promise<AuthResponseData> {
      return request<AuthResponseData>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
    },

    async refresh(): Promise<AuthResponseData> {
      return request<AuthResponseData>('/auth/refresh', {
        method: 'POST',
      });
    },

    async logout(): Promise<{ message?: string }> {
      return request<{ message?: string }>('/auth/logout', {
        method: 'POST',
      });
    },

    async forgotPassword(email: string): Promise<{ message: string }> {
      return request<{ message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
    },

    async resetPassword(token: string, newPassword: string): Promise<{ message: string }> {
      return request<{ message: string }>('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, newPassword }),
      });
    },

    async resetPasswordWithOtp(
      email: string,
      otp: string,
      newPassword: string,
    ): Promise<{ message: string }> {
      return request<{ message: string }>('/auth/reset-password-otp', {
        method: 'POST',
        body: JSON.stringify({ email, otp, newPassword }),
      });
    },
  },

  // Dashboard methods
  dashboard: {
    async getMyDashboard(): Promise<DashboardMeData> {
      return request<DashboardMeData>('/dashboard/me');
    },

    async getTeamDashboard(managerId?: string): Promise<SubordinateMetrics[]> {
      const endpoint = managerId ? `/dashboard/team?managerId=${encodeURIComponent(managerId)}` : '/dashboard/team';
      return request<SubordinateMetrics[]>(endpoint);
    },
  },

  async getMyDashboard(): Promise<DashboardMeData> {
    return request<DashboardMeData>('/dashboard/me');
  },

  // Enquiry methods
  enquiries: {
    async list(params: EnquiriesQueryParams = {}): Promise<EnquiryListResponse> {
      const searchParams = new URLSearchParams();
      if (params.page) searchParams.set('page', String(params.page));
      if (params.limit) searchParams.set('limit', String(params.limit));
      if (params.status) searchParams.set('status', params.status);
      if (params.priority) searchParams.set('priority', params.priority);
      if (params.assignedToId) searchParams.set('assignedToId', params.assignedToId);
      if (params.customerId) searchParams.set('customerId', params.customerId);
      if (params.search && params.search.trim()) searchParams.set('search', params.search.trim());

      const queryStr = searchParams.toString();
      const endpoint = queryStr ? `/enquiries?${queryStr}` : '/enquiries';
      return request<EnquiryListResponse>(endpoint);
    },

    async getById(id: string): Promise<Enquiry> {
      const res = await request<{ enquiry: Enquiry }>(`/enquiries/${encodeURIComponent(id)}`);
      return res.enquiry;
    },

    async getByCode(code: string): Promise<Enquiry> {
      const res = await request<{ enquiry: Enquiry }>(`/enquiries/code/${encodeURIComponent(code.trim().toUpperCase())}`);
      return res.enquiry;
    },

    async create(payload: CreateEnquiryPayload): Promise<Enquiry> {
      const res = await request<{ enquiry: Enquiry }>('/enquiries', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      return res.enquiry;
    },

    async update(id: string, payload: UpdateEnquiryPayload): Promise<Enquiry> {
      const res = await request<{ enquiry: Enquiry }>(`/enquiries/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      return res.enquiry;
    },

    async changeStatus(id: string, payload: ChangeStatusPayload): Promise<Enquiry> {
      const res = await request<{ enquiry: Enquiry }>(`/enquiries/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      return res.enquiry;
    },

    async assign(id: string, assignedToId: string): Promise<Enquiry> {
      const res = await request<{ enquiry: Enquiry }>(`/enquiries/${encodeURIComponent(id)}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({ assignedToId }),
      });
      return res.enquiry;
    },

    async lookupGst(gstin: string): Promise<GstLookupData> {
      return request<GstLookupData>(`/enquiries/gst-lookup/${encodeURIComponent(gstin.trim().toUpperCase())}`);
    },

    async exportCsv(params: Omit<EnquiriesQueryParams, 'page' | 'limit'> = {}): Promise<void> {
      const searchParams = new URLSearchParams();
      if (params.status) searchParams.set('status', params.status);
      if (params.priority) searchParams.set('priority', params.priority);
      if (params.assignedToId) searchParams.set('assignedToId', params.assignedToId);
      if (params.customerId) searchParams.set('customerId', params.customerId);
      if (params.search && params.search.trim()) searchParams.set('search', params.search.trim());

      const queryStr = searchParams.toString();
      const endpoint = queryStr ? `/enquiries/export?${queryStr}` : '/enquiries/export';

      const headers: Record<string, string> = {};
      if (inMemoryAccessToken) {
        headers['Authorization'] = `Bearer ${inMemoryAccessToken}`;
      }

      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        method: 'GET',
        headers,
        credentials: 'include',
      });

      if (!response.ok) {
        let errMsg = `Export failed with status ${response.status}`;
        try {
          const errJson = await response.json();
          if (errJson.message) errMsg = errJson.message;
        } catch {
          // ignore
        }
        throw new Error(errMsg);
      }

      const blob = await response.blob();
      const disposition = response.headers.get('content-disposition');
      let filename = `hb-crm-enquiries-${new Date().toISOString().slice(0, 10)}.csv`;
      if (disposition) {
        const match = disposition.match(/filename="?([^"]+)"?/);
        if (match && match[1]) filename = match[1];
      }

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    },

    async exportSingleCsv(id: string): Promise<void> {
      const headers: Record<string, string> = {};
      if (inMemoryAccessToken) {
        headers['Authorization'] = `Bearer ${inMemoryAccessToken}`;
      }

      const response = await fetch(`${API_BASE_URL}/enquiries/${encodeURIComponent(id)}/export`, {
        method: 'GET',
        headers,
        credentials: 'include',
      });

      if (!response.ok) {
        let errMsg = `Export failed with status ${response.status}`;
        try {
          const errJson = await response.json();
          if (errJson.message) errMsg = errJson.message;
        } catch {
          // ignore
        }
        throw new Error(errMsg);
      }

      const blob = await response.blob();
      const disposition = response.headers.get('content-disposition');
      let filename = `enquiry-${id.slice(-6)}.csv`;
      if (disposition) {
        const match = disposition.match(/filename="?([^"]+)"?/);
        if (match && match[1]) filename = match[1];
      }

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    },
  },

  // Follow-up methods
  followups: {
    async create(payload: CreateFollowupPayload): Promise<Followup> {
      const res = await request<{ followup: Followup }>('/followups', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      return res.followup;
    },

    async complete(id: string): Promise<{ completed: Followup; nextFollowup: Followup | null }> {
      return request<{ completed: Followup; nextFollowup: Followup | null }>(
        `/followups/${encodeURIComponent(id)}/complete`,
        { method: 'PATCH' },
      );
    },

    async reassign(id: string, assignedToId: string): Promise<Followup> {
      const res = await request<{ followup: Followup }>(
        `/followups/${encodeURIComponent(id)}/reassign`,
        {
          method: 'PATCH',
          body: JSON.stringify({ assignedToId }),
        },
      );
      return res.followup;
    },

    async list(params: {
      page?: number;
      limit?: number;
      status?: FollowupStatus;
      dueBefore?: string;
      dueAfter?: string;
      enquiryId?: string;
      customerId?: string;
      assignedToId?: string;
    } = {}): Promise<{ followups: Followup[]; meta: { total: number; page: number; limit: number; totalPages: number } }> {
      const sp = new URLSearchParams();
      if (params.page) sp.set('page', String(params.page));
      if (params.limit) sp.set('limit', String(params.limit));
      if (params.status) sp.set('status', params.status);
      if (params.dueBefore) sp.set('dueBefore', params.dueBefore);
      if (params.dueAfter) sp.set('dueAfter', params.dueAfter);
      if (params.enquiryId) sp.set('enquiryId', params.enquiryId);
      if (params.customerId) sp.set('customerId', params.customerId);
      if (params.assignedToId) sp.set('assignedToId', params.assignedToId);
      const qs = sp.toString();
      return request<{ followups: Followup[]; meta: { total: number; page: number; limit: number; totalPages: number } }>(
        qs ? `/followups?${qs}` : '/followups',
      );
    },
  },

  // Quotation methods
  quotations: {
    async list(params: QuotationsQueryParams = {}): Promise<QuotationListResponse> {
      const sp = new URLSearchParams();
      if (params.page) sp.set('page', String(params.page));
      if (params.limit) sp.set('limit', String(params.limit));
      if (params.status) sp.set('status', params.status);
      if (params.search && params.search.trim()) sp.set('search', params.search.trim());
      if (params.enquiryId) sp.set('enquiryId', params.enquiryId);
      const qs = sp.toString();
      const res = await request<{ status: string; data: QuotationListResponse } | QuotationListResponse>(
        qs ? `/quotations?${qs}` : '/quotations',
      );
      if ('data' in res && res.data) {
        return res.data;
      }
      return res as QuotationListResponse;
    },

    async create(payload: CreateQuotationPayload, enquiryId?: string): Promise<Quotation> {
      const endpoint = enquiryId ? `/enquiries/${encodeURIComponent(enquiryId)}/quotations` : '/quotations';
      const res = await request<{ status: string; data: Quotation } | Quotation>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if ('data' in res && res.data) {
        return res.data;
      }
      return res as Quotation;
    },

    async markWhatsAppSent(quotationId: string): Promise<Quotation> {
      const res = await request<{ status: string; data: Quotation } | Quotation>(
        `/quotations/${encodeURIComponent(quotationId)}/whatsapp-sent`,
        {
          method: 'POST',
        },
      );
      if ('data' in res && res.data) {
        return res.data;
      }
      return res as Quotation;
    },

    async transitionStatus(
      quotationId: string,
      payload: TransitionQuotationPayload,
    ): Promise<Quotation> {
      const res = await request<{ status: string; data: Quotation } | Quotation>(
        `/quotations/${encodeURIComponent(quotationId)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        },
      );
      if ('data' in res && res.data) {
        return res.data;
      }
      return res as Quotation;
    },

    async getById(quotationId: string): Promise<Quotation> {
      const res = await request<{ status: string; data: Quotation } | Quotation>(
        `/quotations/${encodeURIComponent(quotationId)}`,
      );
      if ('data' in res && res.data) {
        return res.data;
      }
      return res as Quotation;
    },

    async getPublicById(identifier: string): Promise<Quotation> {
      const res = await request<{ status: string; data: Quotation } | Quotation>(
        `/quotations/public/${encodeURIComponent(identifier)}`,
      );
      if ('data' in res && res.data) {
        return res.data;
      }
      return res as Quotation;
    },

    async createRevision(
      quotationId: string,
      payload: Partial<CreateQuotationPayload>,
    ): Promise<Quotation> {
      const res = await request<{ status: string; data: Quotation } | Quotation>(
        `/quotations/${encodeURIComponent(quotationId)}/revise`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      );
      if ('data' in res && res.data) {
        return res.data;
      }
      return res as Quotation;
    },

    async calculate(payload: {
      items: QuotationLineItem[];
      placeOfSupplyStateCode?: string | null;
      placeOfSupplyName?: string | null;
      customerGstin?: string | null;
      applyRoundOff?: boolean;
    }): Promise<unknown> {
      const res = await request<{ status: string; data: unknown } | unknown>('/quotations/calculate', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (res && typeof res === 'object' && 'data' in res) {
        return (res as { data: unknown }).data;
      }
      return res;
    },
  },

  // Attachment methods
  attachments: {
    upload(payload: UploadAttachmentPayload): Promise<Attachment> {
      return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        const formData = new FormData();
        formData.append('file', payload.file);
        if (payload.enquiryId) {
          formData.append('enquiryId', payload.enquiryId);
        }
        if (payload.customerId) {
          formData.append('customerId', payload.customerId);
        }

        xhr.open('POST', `${API_BASE_URL}/attachments`);
        xhr.withCredentials = true;

        const token = getAccessToken();
        if (token) {
          xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        }

        if (xhr.upload && payload.onProgress) {
          xhr.upload.onprogress = (event) => {
            if (event.lengthComputable) {
              const percent = Math.round((event.loaded / event.total) * 100);
              payload.onProgress!(percent);
            }
          };
        }

        xhr.onload = () => {
          try {
            const res = JSON.parse(xhr.responseText);
            if (xhr.status >= 200 && xhr.status < 300) {
              resolve(res.data);
            } else {
              reject(new Error(res.message || `Upload failed with status ${xhr.status}`));
            }
          } catch {
            reject(new Error(`Upload failed with status ${xhr.status}`));
          }
        };

        xhr.onerror = () => {
          reject(new Error('Network error during file upload.'));
        };

        xhr.send(formData);
      });
    },

    async getDownloadUrl(attachmentId: string): Promise<DownloadAttachmentResponse> {
      return request<DownloadAttachmentResponse>(
        `/attachments/${encodeURIComponent(attachmentId)}/download`,
      );
    },

    async delete(attachmentId: string): Promise<{ deleted: boolean; attachmentId: string }> {
      return request<{ deleted: boolean; attachmentId: string }>(
        `/attachments/${encodeURIComponent(attachmentId)}`,
        {
          method: 'DELETE',
        },
      );
    },
  },

  // Performance Reports methods
  reports: {
    async getPerformance(
      params: PerformanceReportQueryParams = {},
    ): Promise<UserPerformanceMetrics[]> {
      const searchParams = new URLSearchParams();
      if (params.startDate) searchParams.set('startDate', params.startDate);
      if (params.endDate) searchParams.set('endDate', params.endDate);
      if (params.userId) searchParams.set('userId', params.userId);

      const qs = searchParams.toString();
      const endpoint = qs ? `/reports/performance?${qs}` : '/reports/performance';
      return request<UserPerformanceMetrics[]>(endpoint);
    },
  },

  // Global search methods
  search: {
    async query(q: string): Promise<SearchResultItem[]> {
      if (!q || !q.trim()) return [];
      return request<SearchResultItem[]>(`/search?q=${encodeURIComponent(q.trim())}`);
    },
  },

  // Admin User Management methods
  users: {
    async list(params: ListUsersQueryParams = {}): Promise<AdminUser[]> {
      const searchParams = new URLSearchParams();
      if (params.role) searchParams.set('role', params.role);
      if (params.isActive !== undefined) searchParams.set('isActive', String(params.isActive));

      const qs = searchParams.toString();
      const endpoint = qs ? `/users?${qs}` : '/users';
      return request<AdminUser[]>(endpoint);
    },

    async create(payload: CreateUserPayload): Promise<User> {
      const res = await request<{ user: User }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      return res.user;
    },

    async update(
      id: string,
      payload: { name?: string; role?: Role; supervisorId?: string | null },
    ): Promise<AdminUser> {
      return request<AdminUser>(`/users/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    },

    async setStatus(id: string, isActive: boolean): Promise<AdminUser> {
      return request<AdminUser>(`/users/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive }),
      });
    },

    async delete(id: string): Promise<{ id: string; name: string }> {
      return request<{ id: string; name: string }>(`/users/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },

    async updatePassword(id: string, newPassword: string): Promise<{ id: string; name: string }> {
      return request<{ id: string; name: string }>(`/users/${encodeURIComponent(id)}/password`, {
        method: 'PATCH',
        body: JSON.stringify({ newPassword }),
      });
    },

    async getProfile(userId: string): Promise<UserProfileData> {
      return request<UserProfileData>(`/users/${encodeURIComponent(userId)}/profile`);
    },

    async listEmployees(): Promise<Pick<AdminUser, 'id' | 'name' | 'email'>[]> {
      return request<Pick<AdminUser, 'id' | 'name' | 'email'>[]>('/users/employees');
    },
  },

  // In-app Notifications methods
  notifications: {
    async list(params: NotificationsQueryParams = {}): Promise<NotificationsListResponse> {
      const searchParams = new URLSearchParams();
      if (params.page) searchParams.set('page', String(params.page));
      if (params.limit) searchParams.set('limit', String(params.limit));
      if (params.unreadOnly !== undefined) searchParams.set('unreadOnly', String(params.unreadOnly));

      const qs = searchParams.toString();
      const endpoint = qs ? `/notifications?${qs}` : '/notifications';
      return request<NotificationsListResponse>(endpoint);
    },

    async markRead(id: string): Promise<{ notification: AppNotification }> {
      return request<{ notification: AppNotification }>(
        `/notifications/${encodeURIComponent(id)}/read`,
        {
          method: 'PATCH',
        },
      );
    },

    async markAllRead(): Promise<{ markedCount: number }> {
      return request<{ markedCount: number }>('/notifications/read-all', {
        method: 'PATCH',
      });
    },
  },

  // Bulk CSV Import methods (Manager+ only)
  import: {
    async enquiries(file: File): Promise<ImportEnquiriesResult> {
      const formData = new FormData();
      formData.append('file', file);
      return request<ImportEnquiriesResult>('/import/enquiries', {
        method: 'POST',
        body: formData,
      });
    },
  },

  // System Configuration methods (Admin-only settings, authenticated status check)
  settings: {
    async get(): Promise<SystemSettings> {
      return request<SystemSettings>('/settings');
    },

    async update(payload: { allowEmployeeReassignment: boolean }): Promise<SystemSettings> {
      return request<SystemSettings>('/settings', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    },

    async getForwardingStatus(): Promise<{ allowEmployeeReassignment: boolean }> {
      return request<{ allowEmployeeReassignment: boolean }>('/settings/forwarding-status');
    },
  },

  // Products and Price List methods
  products: {
    async list(params: ProductsQueryParams = {}): Promise<ProductListResponse> {
      const sp = new URLSearchParams();
      if (params.page) sp.set('page', String(params.page));
      if (params.limit) sp.set('limit', String(params.limit));
      if (params.search && params.search.trim()) sp.set('search', params.search.trim());
      if (params.brand) sp.set('brand', params.brand);
      if (params.category) sp.set('category', params.category);
      if (params.isActive !== undefined) sp.set('isActive', String(params.isActive));
      const qs = sp.toString();
      const res = await request<{ status: string; data: ProductListResponse } | ProductListResponse>(
        qs ? `/products?${qs}` : '/products',
      );
      if ('data' in res && res.data) {
        return res.data;
      }
      return res as ProductListResponse;
    },

    async search(searchTerm: string, limit: number = 15): Promise<Product[]> {
      const sp = new URLSearchParams();
      if (searchTerm) sp.set('q', searchTerm);
      if (limit) sp.set('limit', String(limit));
      const res = await request<{ status: string; data: Product[] } | Product[]>(
        `/products/search?${sp.toString()}`,
      );
      if ('data' in res && res.data) {
        return res.data;
      }
      return res as Product[];
    },

    async getById(id: string): Promise<Product> {
      const res = await request<{ status: string; data: Product } | Product>(
        `/products/${encodeURIComponent(id)}`,
      );
      if ('data' in res && res.data) {
        return res.data;
      }
      return res as Product;
    },

    async create(payload: CreateProductPayload): Promise<Product> {
      const res = await request<{ status: string; data: Product } | Product>('/products', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if ('data' in res && res.data) {
        return res.data;
      }
      return res as Product;
    },

    async update(id: string, payload: UpdateProductPayload): Promise<Product> {
      const res = await request<{ status: string; data: Product } | Product>(
        `/products/${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        },
      );
      if ('data' in res && res.data) {
        return res.data;
      }
      return res as Product;
    },

    async bulkUploadCsv(file: File): Promise<BulkProductUpsertResult> {
      const formData = new FormData();
      formData.append('file', file);
      const res = await request<{ status: string; data: BulkProductUpsertResult } | BulkProductUpsertResult>(
        '/products/bulk-csv',
        {
          method: 'POST',
          body: formData,
        },
      );
      if ('data' in res && res.data) {
        return res.data;
      }
      return res as BulkProductUpsertResult;
    },

    async exportCsv(brand?: string): Promise<void> {
      const headers: Record<string, string> = {};
      if (inMemoryAccessToken) {
        headers['Authorization'] = `Bearer ${inMemoryAccessToken}`;
      }
      const qs = brand && brand !== 'ALL' ? `?brand=${encodeURIComponent(brand)}` : '';
      const response = await fetch(`${API_BASE_URL}/products/export${qs}`, {
        method: 'GET',
        headers,
        credentials: 'include',
      });
      if (!response.ok) {
        throw new Error(`Export failed with status ${response.status}`);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `products-catalog-${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    },

    async downloadTemplate(): Promise<void> {
      const headers: Record<string, string> = {};
      if (inMemoryAccessToken) {
        headers['Authorization'] = `Bearer ${inMemoryAccessToken}`;
      }
      const response = await fetch(`${API_BASE_URL}/products/template`, {
        method: 'GET',
        headers,
        credentials: 'include',
      });
      if (!response.ok) {
        throw new Error(`Template download failed with status ${response.status}`);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'price-list-template.csv');
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    },
  },

  // Sales Order methods
  salesOrders: {
    async list(params?: SalesOrdersQueryParams): Promise<SalesOrderListResponse> {
      const query = new URLSearchParams();
      if (params?.page) query.append('page', params.page.toString());
      if (params?.limit) query.append('limit', params.limit.toString());
      if (params?.status) query.append('status', params.status);
      if (params?.paymentStatus) query.append('paymentStatus', params.paymentStatus);
      if (params?.search) query.append('search', params.search);
      if (params?.customerId) query.append('customerId', params.customerId);
      if (params?.enquiryId) query.append('enquiryId', params.enquiryId);

      const qs = query.toString();
      const path = qs ? `/sales-orders?${qs}` : '/sales-orders';
      const res = await request<SalesOrderListResponse>(path);
      return res;
    },

    async getById(id: string): Promise<SalesOrder> {
      const res = await request<{ status?: string; success?: boolean; data: SalesOrder } | SalesOrder>(
        `/sales-orders/${encodeURIComponent(id)}`,
      );
      if ('data' in res && res.data) {
        return res.data;
      }
      return res as SalesOrder;
    },

    async create(payload: CreateSalesOrderPayload): Promise<SalesOrder> {
      const res = await request<{ status?: string; success?: boolean; data: SalesOrder } | SalesOrder>(
        '/sales-orders',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      );
      if ('data' in res && res.data) {
        return res.data;
      }
      return res as SalesOrder;
    },

    async updateStatus(
      id: string,
      payload: UpdateSalesOrderStatusPayload,
    ): Promise<SalesOrder> {
      const res = await request<{ status?: string; success?: boolean; data: SalesOrder } | SalesOrder>(
        `/sales-orders/${encodeURIComponent(id)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        },
      );
      if ('data' in res && res.data) {
        return res.data;
      }
      return res as SalesOrder;
    },

    async updateDispatch(
      id: string,
      payload: UpdateDispatchPayload,
    ): Promise<SalesOrder> {
      const res = await request<{ status?: string; success?: boolean; data: SalesOrder } | SalesOrder>(
        `/sales-orders/${encodeURIComponent(id)}/dispatch`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        },
      );
      if ('data' in res && res.data) {
        return res.data;
      }
      return res as SalesOrder;
    },

    async updatePayment(
      id: string,
      payload: UpdateSalesOrderPaymentPayload,
    ): Promise<SalesOrder> {
      const res = await request<{ status?: string; success?: boolean; data: SalesOrder } | SalesOrder>(
        `/sales-orders/${encodeURIComponent(id)}/payment`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        },
      );
      if ('data' in res && res.data) {
        return res.data;
      }
      return res as SalesOrder;
    },
  },
};

export default api;
