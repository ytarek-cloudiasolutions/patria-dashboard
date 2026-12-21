import type { Product } from "../types";

export interface Pagination {
  page: number;
  pages: number;
  total: number;
}

export interface GetProductsRequest {
  search?: string;
  category?: string;
  productType?: string;
  page?: number;
  limit?: number;
  includeInactive?: boolean;
  /** "pos" — the POS's own sell screen: only active, showInPos products (backend-enforced). */
  context?: "pos";
  /**
   * "menu" — real sellable products only, "ingredient" — raw ingredients/
   * recipes only (backend-enforced, same detection used across the app).
   * Without this, pagination was computed over the raw mixed collection
   * while the UI filtered ingredients out of each page client-side — a
   * page of `limit` raw docs could be ALL ingredients, rendering as a
   * blank page even though pagination said there was more to show.
   */
  productKind?: "menu" | "ingredient";
  /** Fetch every page for catalog-style consumers rather than one paginated slice. */
  fetchAllPages?: boolean;
}

export interface GetProductsResponse {
  products: any[];
  page: number;
  pages: number;
  total: number;
}

export interface CreateProductResponse {
  statusCode: number;
  success: boolean;
  message: string;
  data: {
    product: any;
  };
}

export interface GetProductByIdResponse {
  statusCode?: number;
  success?: boolean;
  data?: {
    product: any;
  };
  product?: any;
}

export interface UpdateProductResponse {
  statusCode: number;
  success: boolean;
  message: string;
  data: {
    product: any;
  };
}

export interface DeleteProductResponse {
  message: string;
}

export type ProductsOperation =
  | "fetch"
  | "create"
  | "update"
  | "delete"
  | "toggle";

export type ProductsLoadingState = Record<ProductsOperation, boolean>;
export type ProductsErrorState = Record<ProductsOperation, string | null>;

export interface ProductsState {
  products: Product[];
  ingredients: Product[];
  pagination: Pagination | null;
  togglingProductId: string | null;
  loading: ProductsLoadingState;
  errors: ProductsErrorState;
  successMessage: string | null;
}
