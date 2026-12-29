import { api } from "@/config/api";
import { SUPPLIER_ENDPOINTS } from "../constants/supplierConstants";
import type {
  GetSuppliersResponse,
  CreateSupplierRequest,
} from "../store/supplierTypes";

export const getSuppliers = async (params?: { page?: number; limit?: number }) => {
  const response = await api.get<{
    data?: GetSuppliersResponse;
    message?: string;
  } | GetSuppliersResponse>(
    SUPPLIER_ENDPOINTS.SUPPLIERS,
    { params },
  );
  const body = response.data;
  return body.data && !Array.isArray(body.data) ? body.data : body as GetSuppliersResponse;
};

export const createSupplier = async (data: CreateSupplierRequest) => {
  const response = await api.post<{
    data?: { supplier: any };
    supplier?: any;
    message?: string;
  }>(
    SUPPLIER_ENDPOINTS.SUPPLIERS,
    data,
  );
  return {
    supplier: response.data?.data?.supplier ?? response.data?.supplier,
    message: response.data?.message ?? "",
  };
};

export const updateSupplier = async (id: string, data: Partial<CreateSupplierRequest>) => {
  const response = await api.put<{
    data?: { supplier: any };
    supplier?: any;
    message?: string;
  }>(
    SUPPLIER_ENDPOINTS.SUPPLIER_BY_ID(id),
    data,
  );
  return {
    supplier: response.data?.data?.supplier ?? response.data?.supplier,
    message: response.data?.message ?? "",
  };
};

export const deleteSupplier = async (id: string) => {
  const response = await api.delete<{
    data?: null;
    message?: string;
  }>(
    SUPPLIER_ENDPOINTS.SUPPLIER_BY_ID(id),
  );
  return { message: response.data?.message ?? "" };
};

export const supplierApi = {
  getSuppliers,
  createSupplier,
  updateSupplier,
  deleteSupplier,
};
export default supplierApi;
