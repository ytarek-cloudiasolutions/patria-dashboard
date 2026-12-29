import type {
  Subscription,
  SubscriptionFrequency,
  SubscriptionStatus,
  PaymentStatus,
  RoastLevel,
  ProductGrind,
} from "../types";

export const mapFrequency = (freq: string): SubscriptionFrequency => {
  const norm = (freq || "").toLowerCase().replace(/[\s-_]/g, "");
  if (norm === "biweekly" || norm === "bi-weekly") return "bi-weekly";
  if (norm === "monthly") return "Monthly";
  return "Weekly";
};

export const mapStatus = (status: string): SubscriptionStatus => {
  const norm = (status || "").toLowerCase();
  if (norm === "paused") return "Paused";
  if (norm === "cancelled") return "Cancelled";
  return "Active";
};

export const mapPaymentStatus = (payment: string): PaymentStatus => {
  const norm = (payment || "").toLowerCase();
  if (norm === "paid") return "Paid";
  if (norm === "failed") return "Failed";
  return "Pending";
};

export const formatDeliveryDate = (dateStr: string): string => {
  if (!dateStr) return "—";
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  } catch {
    return dateStr;
  }
};

export const mapSubscription = (s: any): Subscription => {
  const idStr = String(s._id || s.id);
  const ref = s.reference || `#SUB-${idStr.slice(-6).toUpperCase()}`;

  // Subscription records may contain populated refs or bare IDs; tolerate the
  // alternate relation keys used by older API responses as well.
  const cust = s.customerId ?? s.customer ?? s.userId ?? s.user;
  const customerId =
    (typeof cust === "string" ? cust : cust?._id ?? cust?.id ?? cust?.customerId) || "";
  const customerName = cust?.name || cust?.fullName || s.customerName || "Guest";
  const customerEmail = cust?.email || s.customerEmail || "N/A";

  const prod = s.productId ?? s.product;
  const productId =
    (typeof prod === "string" ? prod : prod?._id ?? prod?.id ?? prod?.productId) || "";
  const productName = prod?.name || s.productName || "N/A";

  return {
    id: s._id || s.id,
    reference: ref,
    customerId,
    customerName,
    customerEmail,
    productId,
    productName,
    price: s.totalPrice ?? s.price ?? prod?.price ?? 0,
    roast: "Medium" as RoastLevel,
    grind: "Whole Bean" as ProductGrind,
    quantity: s.quantity ?? 1,
    frequency: mapFrequency(s.frequency || ""),
    nextDelivery: formatDeliveryDate(s.nextDeliveryDate || ""),
    nextDeliveryDateRaw: s.nextDeliveryDate ? s.nextDeliveryDate.slice(0, 10) : "",
    paymentStatus: mapPaymentStatus(s.paymentStatus || ""),
    status: mapStatus(s.status || ""),
  };
};

export const mapSubscriptions = (subscriptions: any[]): Subscription[] => {
  return (subscriptions || []).map(mapSubscription);
};

export const mapUserOption = (u: any) => {
  return {
    id: u._id || u.id,
    name: u.name || u.phone || "User",
    email: u.email || "N/A",
  };
};

export const mapProductOption = (p: any) => {
  return {
    id: p._id || p.id,
    name: p.name || "",
    roast: "Medium" as RoastLevel,
    grind: "Whole Bean" as ProductGrind,
  };
};
