import type {
  AdjustmentType,
  PricingRuleType,
} from "./types";

export const CUSTOMER_CATEGORY_OPTIONS = [
  { value: "Wholesale", label: "Wholesale" },
  { value: "Retail", label: "Retail" },
  { value: "VIP", label: "VIP" },
  { value: "Distributor", label: "Distributor" },
];

export const RULE_TYPE_OPTIONS: { value: PricingRuleType; label: string }[] = [
  { value: "Bulk Discount", label: "Bulk Discount" },
  { value: "Wholesale Tier", label: "Wholesale Tier" },
  { value: "Dynamic Surcharge", label: "Dynamic Surcharge" },
];

export const ADJUSTMENT_TYPE_OPTIONS: {
  value: AdjustmentType;
  label: string;
}[] = [
  { value: "Percentage %", label: "Percentage %" },
  { value: "Fixed Amount", label: "Fixed Amount" },
];
