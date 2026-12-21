import { api } from "@/config/api";

export interface DashboardOverviewParams {
  from?: string;
  to?: string;
  branchId?: string;
}

export interface DashboardSummary {
  totalOrders: number;
  totalRevenue: number;
  totalDiscounts: number;
  totalItemsOrdered: number;
  totalTax: number;
  totalDelivery: number;
}

export interface DailyRevenueEntry {
  _id: string;
  revenue: number;
  orders: number;
}

export interface TopProductEntry {
  name: string;
  quantity: number;
  revenue: number;
}

export interface DashboardOverviewData {
  summary: DashboardSummary;
  trends?: {
    revenueChangePercent?: number;
    ordersChangePercent?: number;
  };
  productCount?: number;
  offerCount?: number;
  staffCount?: number;
  openShifts?: number;
  pendingPOs?: number;
  restockWarnings?: number;
  pendingDineInOrders?: number;
  dailyRevenue: DailyRevenueEntry[];
  topProducts: TopProductEntry[];
  paymentBreakdown: Record<string, number>;
  typeBreakdown: Record<string, number>;
  posRevenuePercent?: number;
}

export type GetDashboardOverviewResponse = DashboardOverviewData;

export const getDashboardOverview = async (
  params?: DashboardOverviewParams,
): Promise<GetDashboardOverviewResponse> => {
  const response = await api.get<GetDashboardOverviewResponse>(
    "/reports/overview",
    { params },
  );
  return response.data;
};

export const dashboardApi = {
  getDashboardOverview,
};

export default dashboardApi;
