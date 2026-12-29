import { api } from "@/config/api";

export interface CashierDiscountItem {
  _id: string;
  name: string;
  discountType?: "percentage" | "fixed";
  value: number;
  requiresApproval: boolean;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface GetCashierDiscountsResponse {
  discounts: CashierDiscountItem[];
}

export interface CreateCashierDiscountRequest {
  name: string;
  discountType?: "percentage" | "fixed";
  value: number;
  requiresApproval: boolean;
}

export interface UpdateCashierDiscountRequest {
  isActive?: boolean;
  name?: string;
  value?: number;
  requiresApproval?: boolean;
}

export interface ApplyDiscountResponseData {
  status: "applied" | "pending";
  order?: {
    orderId?: string;
    discountValue?: number;
    discountAmount?: number;
    total?: number;
    [key: string]: any;
  };
  request?: {
    _id?: string;
    id?: string;
    status?: string;
    [key: string]: any;
  };
}

export type ApplyCashierDiscountResponse = ApplyDiscountResponseData;

export interface DiscountApprovalRequestItem {
  _id?: string;
  id?: string;
  status: "pending" | "approved" | "rejected" | "cancelled" | "canceled";
  discountId?: string;
  discountName?: string;
  discountType?: "percentage" | "fixed";
  discountValue?: number;
  discount?: {
    _id?: string;
    id?: string;
    name?: string;
    discountType?: "percentage" | "fixed";
    value?: number;
  };
  requestedBy?: {
    _id?: string;
    id?: string;
    name?: string;
    email?: string;
    role?: string;
  };
  respondedBy?: {
    _id?: string;
    id?: string;
    name?: string;
    email?: string;
  };
  orderId?: { _id?: string; id?: string; orderId?: string; total?: number } | string;
  createdAt?: string;
  respondedAt?: string | null;
  updatedAt?: string;
}

export interface GetDiscountRequestsResponse {
  requests: DiscountApprovalRequestItem[];
}

const extractDiscountRequests = (
  data: GetDiscountRequestsResponse,
): DiscountApprovalRequestItem[] => {
  if (Array.isArray(data?.requests)) return data.requests;
  throw new Error("Discount requests response did not contain a requests array");
};

interface DiscountResponse {
  discount: CashierDiscountItem;
}

interface DiscountOrderResponse {
  orderId?: string;
  discountValue?: number;
  discountAmount?: number;
  discount?: number;
  total?: number;
  gross?: number;
  discountReason?: string;
}

interface DiscountRequestMutationResponse {
  request: DiscountApprovalRequestItem;
  order?: DiscountOrderResponse;
}

export const cashierDiscountsApi = {
  getCashierDiscounts: async (): Promise<CashierDiscountItem[]> => {
    const response = await api.get<GetCashierDiscountsResponse>("/cashier-discounts");
    if (!Array.isArray(response.data?.discounts)) {
      throw new Error("Cashier discounts response did not contain a discounts array");
    }
    return response.data.discounts;
  },

  createCashierDiscount: async (
    data: CreateCashierDiscountRequest
  ): Promise<CashierDiscountItem> => {
    const response = await api.post<DiscountResponse>(
      "/cashier-discounts",
      data
    );
    if (!response.data?.discount) {
      throw new Error("Cashier discount create response did not contain a discount");
    }
    return response.data.discount;
  },

  updateCashierDiscount: async (
    id: string,
    data: UpdateCashierDiscountRequest
  ): Promise<CashierDiscountItem> => {
    const response = await api.patch<DiscountResponse>(
      `/cashier-discounts/${id}`,
      data
    );
    if (!response.data?.discount) {
      throw new Error("Cashier discount update response did not contain a discount");
    }
    return response.data.discount;
  },

  deleteCashierDiscount: async (id: string): Promise<{ message: string }> => {
    const response = await api.delete<{ message: string }>(`/cashier-discounts/${id}`);
    return response.data;
  },

  /**
   * GET /cashier-discounts/requests
   * Lists pending, approved, or rejected discount requests (Requires ADMIN, MANAGER, or SUPER_ADMIN).
   */
  getDiscountRequests: async (
    status: "pending" | "approved" | "rejected" = "pending"
  ): Promise<DiscountApprovalRequestItem[]> => {
    const response = await api.get<GetDiscountRequestsResponse>(
      "/cashier-discounts/requests",
      { params: { status } }
    );
    return extractDiscountRequests(response.data);
  },

  /**
   * Convenience wrapper for the Approval Requests dashboard page — the API
   * only filters by one status per call (defaulting to "pending"), so this
   * fetches pending/approved/rejected in parallel and merges them for a
   * single "all history" list.
   */
  getAllDiscountRequests: async (): Promise<DiscountApprovalRequestItem[]> => {
    const [pending, approved, rejected] = await Promise.all([
      cashierDiscountsApi.getDiscountRequests("pending"),
      cashierDiscountsApi.getDiscountRequests("approved"),
      cashierDiscountsApi.getDiscountRequests("rejected"),
    ]);
    return [...pending, ...approved, ...rejected];
  },

  /**
   * POST /cashier-discounts/{id}/apply
   * Applies preset or creates pending approval request depending on user role and requiresApproval flag.
   */
  applyCashierDiscount: async (
    presetId: string,
    orderId: string
  ): Promise<ApplyDiscountResponseData> => {
    const response = await api.post<ApplyCashierDiscountResponse>(
      `/cashier-discounts/${presetId}/apply`,
      { orderId }
    );
    return response.data;
  },

  /**
   * POST /cashier-discounts/order-request
   * An ad-hoc (non-preset) discount — the POS's "Select Staff" employee-discount
   * dialog, where the cashier types a one-off value instead of picking a preset.
   * Applied immediately if the requester is already admin/manager/super-admin, or
   * if a valid supervisorEmail/supervisorPassword override is supplied (an
   * on-the-spot manager approval at the same terminal, verified server-side);
   * otherwise falls back to a pending DiscountRequest, same as a preset with
   * requiresApproval:true.
   */
  requestOrderDiscount: async (data: {
    orderId: string;
    discountType: "percentage" | "fixed";
    discountValue: number;
    reason?: string;
    supervisorEmail?: string;
    supervisorPassword?: string;
  }): Promise<ApplyDiscountResponseData> => {
    const response = await api.post<ApplyCashierDiscountResponse>(
      "/cashier-discounts/order-request",
      data
    );
    return response.data;
  },

  /**
   * POST /cashier-discounts/requests/{id}/approve
   * Approves a pending discount request (Requires ADMIN, MANAGER, or SUPER_ADMIN).
   */
  approveDiscountRequest: async (
    requestId: string,
  ): Promise<DiscountRequestMutationResponse> => {
    const response = await api.post<DiscountRequestMutationResponse>(
      `/cashier-discounts/requests/${requestId}/approve`,
    );
    return response.data;
  },

  /**
   * POST /cashier-discounts/requests/{id}/reject
   * Rejects a pending discount request (Requires ADMIN, MANAGER, or SUPER_ADMIN).
   */
  rejectDiscountRequest: async (
    requestId: string,
    reason: string = "Discount not authorized for this order"
  ): Promise<DiscountRequestMutationResponse> => {
    const response = await api.post<DiscountRequestMutationResponse>(
      `/cashier-discounts/requests/${requestId}/reject`,
      { reason },
    );
    return response.data;
  },

  /**
   * POST /cashier-discounts/requests/{id}/cancel
   * Cancels a pending discount request (withdrawn by the requester or manager).
   */
  cancelDiscountRequest: async (
    requestId: string,
  ): Promise<DiscountRequestMutationResponse> => {
    const response = await api.post<DiscountRequestMutationResponse>(
      `/cashier-discounts/requests/${requestId}/cancel`,
    );
    return response.data;
  },

  /**
   * GET /cashier-discounts/requests/mine
   * List the current cashier's own discount requests still needing attention (pending, or resolved-but-unseen).
   */
  getMyDiscountRequests: async (): Promise<DiscountApprovalRequestItem[]> => {
    const response = await api.get<GetDiscountRequestsResponse>(
      "/cashier-discounts/requests/mine"
    );
    return extractDiscountRequests(response.data);
  },

  /**
   * POST /cashier-discounts/requests/{id}/acknowledge
   * Acknowledges a resolved discount request so it no longer appears in the cashier's pending panel.
   */
  acknowledgeDiscountRequest: async (
    requestId: string,
  ): Promise<DiscountRequestMutationResponse> => {
    const response = await api.post<DiscountRequestMutationResponse>(
      `/cashier-discounts/requests/${requestId}/acknowledge`,
    );
    return response.data;
  },
};

export default cashierDiscountsApi;
