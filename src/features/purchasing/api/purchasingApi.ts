import { api } from "@/config/api";
import type {
  GetPurchaseOrdersResponse,
  GetPurchaseOrdersRequest,
  CreatePurchaseOrderRequest,
  CreatePurchaseOrderResponse,
  PurchaseOrderActionResponse,
  ApiEnvelope,
} from "../store/purchasingTypes";

const ENDPOINTS = {
  PURCHASE_ORDERS: "/purchasing",
  PURCHASE_ORDER_SUBMIT: (id: string) => `/purchasing/${id}/submit`,
  PURCHASE_ORDER_CANCEL: (id: string) => `/purchasing/${id}/cancel`,
  PURCHASE_ORDER_PAYMENT: (id: string) => `/purchasing/${id}/payment`,
  PURCHASE_ORDER_RECEIVE: (id: string) => `/purchasing/${id}/receive`,
  PURCHASE_ORDER_BY_ID: (id: string) => `/purchasing/${id}`,
};

export const getPurchaseOrders = async (params?: GetPurchaseOrdersRequest) => {
  const response = await api.get<ApiEnvelope<GetPurchaseOrdersResponse> | GetPurchaseOrdersResponse>(
    ENDPOINTS.PURCHASE_ORDERS,
    { params },
  );
  const body = response.data;
  const payload =
    body && "data" in body && body.data && !Array.isArray(body.data)
      ? body.data
      : body as GetPurchaseOrdersResponse;
  const page = params?.page ?? 1;
  const limit = params?.limit ?? payload.data?.length ?? 10;
  return {
    data: Array.isArray(payload.data) ? payload.data : [],
    pagination: payload.pagination ?? {
      total: payload.data?.length ?? 0,
      page,
      limit,
      totalPages: 1,
      hasNextPage: false,
      hasPrevPage: page > 1,
    },
    stats: payload.stats ?? {
      totalPurchases: 0,
      pendingCount: 0,
      receivedCount: 0,
      cancelledCount: 0,
    },
  };
};

export const getAllPurchaseOrders = async (
  params?: Omit<GetPurchaseOrdersRequest, "page">,
): Promise<GetPurchaseOrdersResponse> => {
  const limit = params?.limit ?? 100;
  const firstPage = await getPurchaseOrders({ ...params, page: 1, limit });
  const orders = [...firstPage.data];
  for (let page = 2; page <= firstPage.pagination.totalPages; page += 1) {
    const response = await getPurchaseOrders({ ...params, page, limit });
    orders.push(...response.data);
  }
  return { ...firstPage, data: orders };
};

export const createPurchaseOrder = async (data: CreatePurchaseOrderRequest) => {
  const response = await api.post<ApiEnvelope<CreatePurchaseOrderResponse> | CreatePurchaseOrderResponse>(
    ENDPOINTS.PURCHASE_ORDERS,
    data,
  );
  const body = response.data;
  const payload = "data" in body && body.data ? body.data : body as CreatePurchaseOrderResponse;
  return { ...payload, message: body.message };
};

export const submitPurchaseOrder = async (id: string) => {
  const response = await api.post<ApiEnvelope<PurchaseOrderActionResponse> | PurchaseOrderActionResponse>(
    ENDPOINTS.PURCHASE_ORDER_SUBMIT(id),
  );
  const body = response.data;
  const payload = "data" in body && body.data ? body.data : body as PurchaseOrderActionResponse;
  return { purchaseOrder: payload.purchaseOrder, message: body.message };
};

export const cancelPurchaseOrder = async (id: string, reason?: string) => {
  const response = await api.post<ApiEnvelope<PurchaseOrderActionResponse> | PurchaseOrderActionResponse>(
    ENDPOINTS.PURCHASE_ORDER_CANCEL(id),
    reason ? { reason } : {},
  );
  const body = response.data;
  const payload = "data" in body && body.data ? body.data : body as PurchaseOrderActionResponse;
  return { purchaseOrder: payload.purchaseOrder, message: body.message };
};

export const makePurchaseOrderPayment = async (
  id: string,
  amount: number,
  options?: {
    paymentMethod?: string;
    referenceNumber?: string;
    notes?: string;
  },
) => {
  const response = await api.post<ApiEnvelope<PurchaseOrderActionResponse> | PurchaseOrderActionResponse>(
    ENDPOINTS.PURCHASE_ORDER_PAYMENT(id),
    {
      amount,
      ...(options?.paymentMethod ? { paymentMethod: options.paymentMethod } : {}),
      ...(options?.referenceNumber ? { referenceNumber: options.referenceNumber } : {}),
      ...(options?.notes ? { notes: options.notes } : {}),
    },
  );
  const body = response.data;
  const payload = "data" in body && body.data ? body.data : body as PurchaseOrderActionResponse;
  return { purchaseOrder: payload.purchaseOrder, message: body.message };
};

export const receivePurchaseOrder = async (
  id: string,
  options?: {
    receivedDate?: string;
    notes?: string;
  },
) => {
  const response = await api.post<ApiEnvelope<PurchaseOrderActionResponse> | PurchaseOrderActionResponse>(
    ENDPOINTS.PURCHASE_ORDER_RECEIVE(id),
    {
      ...(options?.receivedDate ? { receivedDate: options.receivedDate } : {}),
      ...(options?.notes ? { notes: options.notes } : {}),
    },
  );
  const body = response.data;
  const payload = "data" in body && body.data ? body.data : body as PurchaseOrderActionResponse;
  return { purchaseOrder: payload.purchaseOrder, message: body.message };
};

export const deletePurchaseOrder = async (id: string) => {
  const response = await api.delete<ApiEnvelope<null>>(
    ENDPOINTS.PURCHASE_ORDER_BY_ID(id),
  );
  return { message: response.data.message };
};

export const purchasingApi = {
  getPurchaseOrders,
  getAllPurchaseOrders,
  createPurchaseOrder,
  submitPurchaseOrder,
  cancelPurchaseOrder,
  makePurchaseOrderPayment,
  receivePurchaseOrder,
  deletePurchaseOrder,
};
export default purchasingApi;
