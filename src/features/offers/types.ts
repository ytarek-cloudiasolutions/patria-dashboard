export type OfferStatus = "Active" | "Inactive";
export type DiscountType = "percentage" | "fixed";
export type OfferType =
  | "standard"
  | "buy_2_get_1"
  | "priciest_charged"
  | "first_order";

export type OfferDialogTab = "offer" | "banner";

export interface Offer {
  id: string | number;
  offerStatus: boolean;
  offerTitle: string;
  offerDescription: string;
  offerPercentage: number;
  discountType: DiscountType;
  offerValidPeriod: string;
  numberOfProducts: number;
  offerImage?: string;
  startDate?: string;
  endDate?: string;
  usageCount?: number;
  code?: string;
  usageLimit?: number | null;
  minOrderAmount?: number | null;
  claimsCount?: number;
  productIds?: string[];
  isBanner?: boolean;
  releaseDate?: string;
  productId?: string;
  productName?: string;
  offerType?: OfferType;
}

export interface OfferProduct {
  id: string;
  name: string;
  price: number;
}

export interface ComboFixedItem {
  id: string;
  kind: "fixed";
  productId: string;
  quantity: number;
}

export interface ComboChoiceOption {
  productId: string;
  extraPrice: number;
}

export interface ComboChoiceGroup {
  id: string;
  kind: "choice";
  title: string;
  titleAr: string;
  required: boolean;
  quantity?: number;
  options: ComboChoiceOption[];
}

export type ComboItem = ComboFixedItem | ComboChoiceGroup;

export interface ComboDeal {
  id: string;
  name: string;
  nameAr: string;
  description: string;
  descriptionAr: string;
  price: number;
  originalPrice?: number;
  type: string;
  items: ComboItem[];
  isActive: boolean;
}

export type ComboWriteItem = ComboFixedItem | Omit<ComboChoiceGroup, "quantity">;

export interface ComboWriteRequest {
  name: string;
  nameAr: string;
  description: string;
  descriptionAr: string;
  price: number;
  originalPrice?: number;
  type: string;
  items: ComboWriteItem[];
}

export interface OfferFormData {
  productName: string;
  description: string;
  discountType: DiscountType;
  discountValue: string;
  startDate: string;
  endDate: string;
  bannerImage?: string;
  productIds: string[];
  code?: string;
  usageLimit?: string;
  minOrderAmount?: string;
  isBanner?: boolean;
  releaseDate?: string;
  productId?: string;
  offerType?: OfferType;
}

export interface BroadcastFormData {
  title: string;
  body: string;
}

export type WhatsAppTargetType = "random" | "select";

export interface Customer {
  id: string | number;
  name: string;
  phone: string;
}

export interface WhatsAppBroadcastFormData {
  targetType: WhatsAppTargetType;
  customerCount: number | "all" | null;
  customNumber: string;
  selectedCustomerIds: (string | number)[];
  image: File | null;
  body: string;
}
