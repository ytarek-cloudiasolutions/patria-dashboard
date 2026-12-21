import type { Order } from "../types";

export interface GetOrdersRequest {
  page?: number;
  limit?: number;
  status?: string;
  type?: string;
  source?: string;
  paymentStatus?: "pending" | "paid" | "refunded";
  search?: string;
  tableNumber?: number;
  from?: string;
  to?: string;
  /** "any" fetches every order billed to any staff member's personal tab — the Orders page's Staff tab. */
  billedToStaffId?: string;
}

export interface Pagination {
  total: number;
  page: number;
  limit: number;
  totalPages?: number;
  pages?: number;
  hasNextPage?: boolean;
  hasPrevPage?: boolean;
  totalRevenue?: number;
}

export interface GetOrdersResponse {
  orders?: any[];
  data?: any[];
  pagination: Pagination;
}

export interface CreateOrderRequest {
  type: "dine_in" | "takeaway" | "delivery";
  source?: "application" | "pos" | "call";
  tableId?: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  address?: string;
  zone?: string;
  deliveryFee?: number;
  paymentMethod?: string;
  /** Bills this order to a staff member's personal tab (POS "Select Staff" employee-account flow). */
  billedToStaffId?: string;
  items: {
    productId: string;
    quantity: number;
    price: number;
    notes?: string;
    selectedVariants?: {
      group: string;
      option: string;
      priceAdjustment: number;
    }[];
    selectedExtras?: {
      name: string;
      price: number;
    }[];
    excludedIngredients?: {
      productId: string;
      name: string;
    }[];
  }[];
  couponCode?: string;
  notes?: string;
  guestCount?: number;
}

export interface CreateOrderResponse {
  order: any;
  message?: string;
}

export interface GetOrderByIdResponse {
  order: any;
}

export interface UpdateOrderResponse {
  order: any;
  message?: string;
}

export interface DeleteOrderResponse {
  message: string;
}

export type OrdersOperation = "fetch" | "create" | "update" | "delete";

export type OrdersLoadingState = Record<OrdersOperation, boolean>;
export type OrdersErrorState = Record<OrdersOperation, string | null>;

export interface OrdersState {
  orders: Order[];
  pagination: Pagination | null;
  selectedOrder: Order | null;
  loading: OrdersLoadingState;
  errors: OrdersErrorState;
  successMessage: string | null;
}
