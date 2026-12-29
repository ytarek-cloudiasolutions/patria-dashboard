export type PricingRuleType =
  | "Bulk Discount"
  | "Wholesale Tier"
  | "Dynamic Surcharge";

export type AdjustmentType = "Percentage %" | "Fixed Amount";

export interface PricingRule {
  id: string;
  name: string;
  type: PricingRuleType;
  adjustmentType: AdjustmentType;
  value: number;
  minimumQuantity: number;
}

export interface PriceListProduct {
  id: string;
  name: string;
  price: number;
}

export interface WholesalePriceList {
  id: string;
  name: string;
  customerSegment: string;
  products: PriceListProduct[];
  isActive: boolean;
}

export interface PriceListFormData {
  name: string;
  customerSegment: string;
  products: PriceListProduct[];
}

export interface PricingRuleFormData {
  name: string;
  type: PricingRuleType | "";
  adjustmentType: AdjustmentType | "";
  value: string;
  minimumQuantity: string;
}

export interface PricingDateRange {
  from: string;
  to: string;
}
