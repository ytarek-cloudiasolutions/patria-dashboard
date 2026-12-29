import { api } from "@/config/api";
import { INVENTORY_ENDPOINTS } from "../constants/inventoryConstants";
import type {
  GetInventoryParams,
  GetInventoryResponse,
  GetShortagesResponse,
  UpdateStockRequest,
  BulkUpdateStockRequest,
  BulkStockActionRequest,
  ApiEnvelope,
} from "../store/inventoryTypes";

export const getInventory = async (
  paramsOrWarehouseId?: GetInventoryParams | string,
) => {
  const params =
    typeof paramsOrWarehouseId === "string"
      ? { warehouseId: paramsOrWarehouseId }
      : paramsOrWarehouseId;

  const queryParams: Record<string, string> = {};
  if (params?.warehouseId) queryParams.warehouseId = params.warehouseId;
  if (params?.categoryId) queryParams.categoryId = params.categoryId;
  if (params?.search) queryParams.search = params.search;

  const response = await api.get<ApiEnvelope<GetInventoryResponse>>(
    INVENTORY_ENDPOINTS.INVENTORY,
    { params: Object.keys(queryParams).length > 0 ? queryParams : undefined },
  );
  // The documented response is enveloped, while some deployed responses return
  // the payload directly. Accept both shapes at the API boundary.
  return response.data?.data ?? response.data;
};

export const getShortages = async () => {
  const response = await api.get<ApiEnvelope<GetShortagesResponse>>(
    INVENTORY_ENDPOINTS.SHORTAGES,
  );
  return response.data?.data ?? response.data;
};

export const synchronizeInventory = async () => {
  const response = await api.post<ApiEnvelope<{ updated: number }>>(
    INVENTORY_ENDPOINTS.SYNCHRONIZE,
  );
  const payload = response.data?.data ?? response.data;
  return {
    message: response.data?.message ?? "",
    updated: payload?.updated ?? 0,
  };
};

export const updateStock = async (id: string, data: UpdateStockRequest) => {
  const response = await api.put<ApiEnvelope<{ product: object; stockQty: number }>>(
    INVENTORY_ENDPOINTS.STOCK(id),
    data,
  );
  return { message: response.data?.message ?? "" };
};

export const bulkUpdateStock = async (data: BulkUpdateStockRequest) => {
  const response = await api.put<ApiEnvelope<null>>(
    INVENTORY_ENDPOINTS.BULK_UPDATE,
    data,
  );
  return { message: response.data?.message ?? "" };
};

export const bulkStockAction = async (data: BulkStockActionRequest) => {
  const payload: Record<string, any> = {
    warehouseId: data.warehouseId,
    productIds: data.productIds,
    mode: data.mode,
  };
  if (data.mode !== "infinite" && data.quantity !== undefined) {
    payload.quantity = data.quantity;
  }
  if (data.items && data.items.length > 0) {
    payload.items = data.items;
  }
  if (data.postOpeningBalance !== undefined) {
    payload.postOpeningBalance = data.postOpeningBalance;
  }

  const response = await api.post<ApiEnvelope<{ updated: object[]; openingBalance: object | null }>>(
    INVENTORY_ENDPOINTS.BULK_STOCK_ACTION,
    payload,
  );
  return { message: response.data?.message ?? "" };
};

export const inventoryApi = {
  getInventory,
  getShortages,
  synchronizeInventory,
  updateStock,
  bulkUpdateStock,
  bulkStockAction,
};
