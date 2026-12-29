export type OrderStatus =
  | "Pending"
  | "Confirmed"
  | "Delivered"
  | "On the Way"
  | "Cancelled";

export interface OrderReport {
  id: string | number;
  orderNo: string;
  customer: string;
  date: string;
  status: OrderStatus;
  total: number | null;
}

export interface AccountFormData {
  fullName: string;
  email: string;
  phone: string;
}

export interface AccountDateRange {
  from: string;
  to: string;
}
