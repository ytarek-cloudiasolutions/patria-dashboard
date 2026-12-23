import type { InventoryItem } from "../types";

export interface InventoryStats {
  totalProducts: number;
  lowStock: number;
  outOfStock: number;
  inventoryValue: number;
}

export interface InventoryProductResponse {
  _id: string;
  name: string;
  stockQty: number;
  lowStockThreshold: number;
  isInfiniteStock: boolean;
  categoryId: { _id: string; name: string } | null;
  images: string[];
  isActive: boolean;
  price: number;
  status: "in_stock" | "low_stock" | "out_of_stock";
}

export interface GetInventoryParams {
  warehouseId?: string;
  categoryId?: string;
  search?: string;
}

export interface GetInventoryResponse {
  products: InventoryProductResponse[];
  stats: InventoryStats;
}

export interface ShortageResponse {
  product: InventoryProductResponse;
  currentQuantity: number;
  salesRatePerDay: number;
  daysRemaining: number | null;
  expectedExpiryDate: string | null;
  urgencyLevel: "stable" | "good" | "warning" | "critical";
}

export interface GetShortagesResponse {
  shortages: ShortageResponse[];
}

export interface UpdateStockRequest {
  quantity: number;
  stockQty?: number;
  isInfiniteStock?: boolean;
}

export interface BulkUpdateStockRequest {
  updates: Array<{
    id: string | number;
    quantity: number;
    isInfiniteStock?: boolean;
  }>;
}

export interface ApiEnvelope<T> {
  statusCode: number;
  success: boolean;
  message: string;
  data: T;
}

export interface BulkStockActionItem {
  productId: string;
  quantity: number;
}

export interface BulkStockActionRequest {
  warehouseId: string;
  productIds: string[];
  mode: "set" | "add" | "infinite";
  quantity?: number;
  postOpeningBalance?: boolean;
  items?: BulkStockActionItem[];
}

export type InventoryOperation = "fetch" | "fetchShortages" | "update" | "sync";

export interface InventoryLoadingState {
  fetch: boolean;
  fetchShortages: boolean;
  update: boolean;
  sync: boolean;
}

export interface InventoryErrorState {
  fetch: string | null;
  fetchShortages: string | null;
  update: string | null;
  sync: string | null;
}

export interface InventoryState {
  items: InventoryItem[];
  shortages: InventoryItem[];
  stats: InventoryStats;
  lastQueryParams?: GetInventoryParams;
  loading: InventoryLoadingState;
  errors: InventoryErrorState;
  successMessage: string | null;
}
