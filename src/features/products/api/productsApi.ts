import { api } from "@/config/api";
import { PRODUCT_ENDPOINTS } from "../constants/productConstants";
import type {
  GetProductsRequest,
  GetProductsResponse,
  CreateProductResponse,
  GetProductByIdResponse,
  UpdateProductResponse,
  DeleteProductResponse,
} from "../store/productTypes";

export const getProducts = async (params?: GetProductsRequest) => {
  // This used to default `includeInactive: true` for EVERY call to this
  // wrapper — meaning every product list anywhere in the app (the main
  // Products tab, the Ingredients/Recipes tab, search, pagination, all of
  // it) always asked the backend to include soft-deleted products
  // regardless, completely bypassing the backend's own exclusion of them.
  // `includeInactive: true` includes soft-deleted products; ordinary product
  // pickers should omit it so deleted records cannot be selected.
  const response = await api.get<GetProductsResponse>(
    PRODUCT_ENDPOINTS.PRODUCTS,
    { params },
  );
  return response.data;
};

export const getAllProducts = async (
  params?: Omit<GetProductsRequest, "fetchAllPages" | "page">,
) => {
  const firstPage = await getProducts({ ...params, page: 1 });
  if (!Array.isArray(firstPage.products)) {
    throw new Error("Products response did not contain a product list");
  }

  const products = [...firstPage.products];
  const reportedPages = Number(firstPage.pages);
  const totalPages =
    Number.isFinite(reportedPages) && reportedPages > 0
      ? Math.floor(reportedPages)
      : 1;
  for (let page = 2; page <= totalPages; page += 1) {
    const response = await getProducts({ ...params, page });
    if (!Array.isArray(response.products)) {
      throw new Error(`Products response for page ${page} was invalid`);
    }
    products.push(...response.products);
  }

  return { ...firstPage, products };
};

export const createProduct = async (formData: FormData) => {
  const response = await api.post<CreateProductResponse>(
    PRODUCT_ENDPOINTS.PRODUCTS,
    formData,
    {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    },
  );
  return response.data;
};

export const getProductById = async (productId: string) => {
  const response = await api.get<GetProductByIdResponse>(
    PRODUCT_ENDPOINTS.PRODUCT_BY_ID(productId),
  );
  return response.data;
};

export const updateProduct = async (productId: string, formData: FormData) => {
  const response = await api.put<UpdateProductResponse>(
    PRODUCT_ENDPOINTS.PRODUCT_BY_ID(productId),
    formData,
    {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    },
  );
  return response.data;
};

export const deleteProduct = async (productId: string) => {
  const response = await api.delete<DeleteProductResponse>(
    PRODUCT_ENDPOINTS.PRODUCT_BY_ID(productId),
  );
  return response.data;
};

export const toggleProductStatus = async (productId: string) => {
  const response = await api.patch<UpdateProductResponse>(
    PRODUCT_ENDPOINTS.TOGGLE(productId),
  );
  return response.data;
};

export const scanProductByBarcode = async (code: string) => {
  const response = await api.get<any>(
    PRODUCT_ENDPOINTS.SCAN_BY_BARCODE(code),
  );
  return response.data;
};

// Dashboard's Catalog Order page — was browser localStorage only before,
// never synced across staff/devices and never reflected in the customer
// app's own product listing order.
export const reorderProducts = async (productIds: string[]) => {
  const response = await api.put("/products/reorder", { productIds });
  return response.data;
};

export const productsApi = {
  getProducts,
  getAllProducts,
  createProduct,
  getProductById,
  updateProduct,
  deleteProduct,
  toggleProductStatus,
  scanProductByBarcode,
  reorderProducts,
};

