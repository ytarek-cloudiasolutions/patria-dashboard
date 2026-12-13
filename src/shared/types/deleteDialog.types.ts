export interface DeleteDialogProps {
  item: string;
  type:
    | "offer"
    | "banner"
    | "combo"
    | "discount"
    | "notification"
    | "product"
    | "ingredient"
    | "delivery zone"
    | "table"
    | "reservation"
    | "category"
    | "coupon"
    | "order"
    | "subscription"
    | "supplier"
    | "kitchen"
    | "warehouse"
    | "customer"
    | "user"
    | "admin"
    | "manager"
    | "subscriber"
    | "staff"
    | "review"
    | "driver"
    | "pricing rule"
    | "price list"
    | "shift"
    | "adjustment"
    | "purchase order";
  /**
   * When true, render the type before the name (e.g.
   * "Delete user 'Ahmed'") and use "that" qualifier in the description.
   * Defaults to false (current "<name> <type>" phrasing).
   */
  typeBeforeName?: boolean;
}
