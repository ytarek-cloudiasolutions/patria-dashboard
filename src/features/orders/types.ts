import type { RecipeItem } from "@/features/products/api/recipeApi";

export type OrderStatus =
  | "Pending"
  | "Confirmed"
  | "Preparing"
  | "Ready"
  | "On The Way"
  | "Delivered"
  | "Completed"
  | "Cancelled";

export type OrderSource = "application" | "pos" | "call" | "staff";

export type StaffOrderStatus = "Charged to tab" | "Paid";

export type OrderStatusFilter = "All statuses" | OrderStatus;

export type OrderCategory =
  | "All Categories"
  | "Sandwiches"
  | "Coffee"
  | "Bakery"
  | "Meals";

export type PaymentState = "Paid" | "Waiting for payment" | "None";

export interface RecipeExclusion {
  productId: string;
  name: string;
}

export interface OrderLineItem {
  id: string | number;
  productId?: string | number;
  name: string;
  quantity: number;
  unitPrice: number;
  note?: string;
  selectedVariants?: {
    group: string;
    option: string;
    priceAdjustment: number;
  }[];
  selectedExtras?: {
    name: string;
    price: number;
  }[];
  excludedIngredients?: RecipeExclusion[];
}

export interface Order {
  id: string;
  orderId?: string | null;
  isNew?: boolean;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  address: string;
  zone?: string;
  date: string;
  time: string;
  createdAt?: string;
  createdByName?: string;
  createdByRole?: string;
  total: number;
  /** Total before any discount/points redemption (subtotal + tax). */
  gross?: number;
  subtotal: number;
  discount: number;
  discountType?: "fixed" | "percentage";
  discountValue?: number;
  discountSource?: "manual" | "coupon" | "offer" | "mixed" | null;
  appDiscount?: number;
  pointsDiscountAmount?: number;
  /** Coupon/discount code typed in the call-center "New Order" wizard, forwarded to the backend for real validation+application. */
  discountCode?: string;
  deliveryFee: number;
  tax?: number;
  status: OrderStatus;
  category: Exclude<OrderCategory, "All Categories">;
  source: OrderSource;
  paymentMethod: string;
  paymentState: PaymentState;
  items: OrderLineItem[];
  type?: string;
  driver?: string;
  billedToStaffId?: string;
  isStaffOrder?: boolean;
  staffName?: string;
  staffStatus?: StaffOrderStatus;
}

export interface OrdersSummary {
  revenue: number;
  totalOrders: number;
  pending: number;
  delivered: number;
}

export interface StaffOrdersSummary {
  revenue: number;
  totalStaffOrders: number;
  totalTabAmount: number;
  employeeCount: number;
}

/** A single selectable add-on for a product (multi-select checkboxes). */
export interface ProductExtra {
  id: string | number;
  name: string;
  price: number;
}

/** One option inside a single-select variant group (radio buttons). */
export interface ProductVariantOption {
  id: string | number;
  name: string;
  price: number;
}

/** A required single-select group such as "Roast Level" or "Grind Type". */
export interface ProductVariantGroup {
  id: string | number;
  name: string;
  required?: boolean;
  options: ProductVariantOption[];
}

export interface ProductOption {
  id: string | number;
  name: string;
  unitPrice: number;
  category: Exclude<OrderCategory, "All Categories">;
  showInPos?: boolean;
  customizable?: boolean;
  variantGroups?: ProductVariantGroup[];
  extras?: ProductExtra[];
  recipe?: RecipeItem[];
}

/** A configured product sitting in the order builder cart. */
export interface CartLineItem {
  /** Unique per cart line (a product configured differently is a new line). */
  uid: string;
  productId: string | number;
  name: string;
  basePrice: number;
  /** Per-unit price including the selected variants + extras. */
  unitPrice: number;
  quantity: number;
  variantSelections: { groupName: string; optionName: string; price: number }[];
  extras: { name: string; price: number }[];
  specialRequest?: string;
  excludedIngredients?: RecipeExclusion[];
}

/** A delivery zone available when taking a phone/call order. */
export interface DeliveryZone {
  id: string;
  name: string;
  deliveryFee: number;
  minOrder: number;
}

export interface Driver {
  id: string;
  name: string;
}

export interface CustomerAddress {
  _id?: string;
  id?: string;
  label?: string;
  area?: string;
  zone?: string;
  zoneId?: string;
  buildingName?: string;
  apartmentNo?: string;
  floor?: string;
  street?: string;
  city?: string;
  phone?: string;
  isDefault?: boolean;
  source?: string;
  details?: string;
  lat?: number;
  lng?: number;
}

/** A customer record matched by phone number during a call order. */
export interface CustomerLookup {
  id?: string;
  name: string;
  phone: string;
  lastAddress: string;
  tier: string;
  addresses?: CustomerAddress[];
}
