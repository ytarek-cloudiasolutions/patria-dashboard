export type PurchaseOrderStatus = "draft" | "submitted" | "received" | "cancelled";

export interface PurchaseOrderItem {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  total?: number;
}

export interface ApiPurchaseOrder {
  _id: string;
  poNumber: string;
  supplierId: string | Record<string, unknown>;
  warehouseId: string | Record<string, unknown>;
  items: PurchaseOrderItem[];
  status: PurchaseOrderStatus;
  totalAmount: number;
  notes?: string;
  createdAt: string;
}

export interface GetPurchaseOrdersRequest {
  page?: number;
  limit?: number;
}

export interface Pagination {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface GetPurchaseOrdersResponse {
  data: ApiPurchaseOrder[];
  pagination: Pagination;
  stats: PurchaseOrderStats;
}

export interface PurchaseOrderStats {
  totalPurchases: number;
  pendingCount: number;
  receivedCount: number;
  cancelledCount: number;
}

export interface ApiEnvelope<T> {
  statusCode: number;
  success: boolean;
  message: string;
  data: T;
}

export interface CreatePurchaseOrderRequest {
  supplierId: string;
  warehouseId: string;
  expectedDeliveryDate?: string;
  items: Array<{
    productId: string;
    productName: string;
    quantity: number;
    // Backend (purchaseController.createPurchaseOrder) reads `unitCost` to
    // compute each line's subtotal — was `unitPrice`, a key the backend
    // never read, so every PO's subtotal/totalAmount computed as 0.
    unitCost: number;
  }>;
  notes?: string;
}

export interface CreatePurchaseOrderResponse {
  purchaseOrder: ApiPurchaseOrder;
  message?: string;
}

export interface PurchaseOrderActionResponse {
  purchaseOrder: ApiPurchaseOrder;
  message?: string;
}

export type PurchasingOperation = "fetch" | "create" | "submit" | "cancel";

export interface PurchasingLoadingState {
  fetch: boolean;
  create: boolean;
  submit: boolean;
  cancel: boolean;
}

export interface PurchasingErrorState {
  fetch: string | null;
  create: string | null;
  submit: string | null;
  cancel: string | null;
}

export interface PurchasingState {
  purchaseOrders: ApiPurchaseOrder[];
  pagination: Pagination | null;
  stats: PurchaseOrderStats;
  loading: PurchasingLoadingState;
  errors: PurchasingErrorState;
  successMessage: string | null;
}
