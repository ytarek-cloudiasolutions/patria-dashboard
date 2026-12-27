import { api } from "@/config/api";
import type {
  GetWarehousesResponse,
  GetTransfersResponse,
  CreateWarehouseRequest,
  UpdateWarehouseRequest,
  CreateTransferRequest,
  UpdateTransferStatusRequest,
  Warehouse,
  Transfer,
} from "../store/warehousesTypes";

const BASE = "/warehouses";

type ApiEnvelope<T> = { data?: T; message?: string } & Partial<T>;

const unwrap = <T>(payload: ApiEnvelope<T>): T => {
  // The documented API uses { data: ... }; some deployed endpoints return the
  // inner object directly. Accept both wire shapes at this boundary.
  return (payload?.data ?? payload) as T;
};

export const getWarehouses = async (): Promise<GetWarehousesResponse> => {
  const response = await api.get<ApiEnvelope<GetWarehousesResponse>>(BASE);
  return unwrap(response.data);
};

export const createWarehouse = async (
  data: CreateWarehouseRequest,
): Promise<{ warehouse: Warehouse }> => {
  const response = await api.post<ApiEnvelope<{ warehouse: Warehouse }>>(BASE, data);
  return unwrap(response.data);
};

export const updateWarehouse = async (
  id: string,
  data: UpdateWarehouseRequest,
): Promise<{ warehouse: Warehouse }> => {
  const response = await api.put<ApiEnvelope<{ warehouse: Warehouse }>>(
    `${BASE}/${id}`,
    data,
  );
  return unwrap(response.data);
};

export const deleteWarehouse = async (
  id: string,
): Promise<{ message: string }> => {
  const response = await api.delete<ApiEnvelope<{ message: string } | null>>(`${BASE}/${id}`);
  const payload = response.data;
  const nested = payload?.data;
  return {
    message:
      payload?.message ??
      (nested && typeof nested === "object" ? nested.message : undefined) ??
      "Warehouse deleted",
  };
};

export const getTransfers = async (): Promise<GetTransfersResponse> => {
  const pageSize = 100;
  const first = await api.get<ApiEnvelope<GetTransfersResponse & { pagination?: { totalPages?: number } }>>(
    `${BASE}/transfers`,
    { params: { page: 1, limit: pageSize } },
  );
  const firstPage = unwrap(first.data);
  const transfers = Array.isArray(firstPage.transfers) ? [...firstPage.transfers] : [];
  const totalPages = Math.max(1, Number(firstPage.pagination?.totalPages) || 1);

  for (let page = 2; page <= totalPages; page += 1) {
    const response = await api.get<ApiEnvelope<GetTransfersResponse>>(
      `${BASE}/transfers`,
      { params: { page, limit: pageSize } },
    );
    const pageData = unwrap(response.data);
    if (Array.isArray(pageData.transfers)) transfers.push(...pageData.transfers);
  }

  return { transfers };
};

export const createTransfer = async (
  data: CreateTransferRequest,
): Promise<{ transfer: Transfer }> => {
  const response = await api.post<ApiEnvelope<{ transfer: Transfer }>>(
    `${BASE}/transfers`,
    data,
  );
  return unwrap(response.data);
};

export const updateTransferStatus = async (
  id: string,
  data: UpdateTransferStatusRequest,
): Promise<{ transfer: Transfer }> => {
  const response = await api.patch<ApiEnvelope<{ transfer: Transfer }>>(
    `${BASE}/transfers/${id}/status`,
    data,
  );
  return unwrap(response.data);
};

export const warehousesApi = {
  getWarehouses,
  createWarehouse,
  updateWarehouse,
  deleteWarehouse,
  getTransfers,
  createTransfer,
  updateTransferStatus,
};

export default warehousesApi;
