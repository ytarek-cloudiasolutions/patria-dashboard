import { useCallback, useEffect, useState } from "react";
import {
  TrendingUp,
  ShoppingBag,
  Coffee,
  Tag,
  Wallet,
  Users,
  DollarSign,
  Bell,
  CalendarDays,
  LayoutDashboard,
  RefreshCw,
  Clock,
} from "lucide-react";
import axios from "axios";
import { api } from "@/config/api";
import { getDashboardOverview } from "./api/dashboardApi";
import { getSocket } from "@/shared/lib/socket";
import { showErrorToast } from "@/shared/utils/toast";
import { DASHBOARD_DATE } from "./data";
import type {
  DashboardMetric,
  LiveOrder,
  PerformanceIndicator,
  RevenuePoint,
  SoldProduct,
} from "./types";

import DashboardMetrics from "./components/DashboardMetrics";
import LiveOrderStream from "./components/LiveOrderStream";
import PerformanceIndicators from "./components/PerformanceIndicators";
import RevenueTrendChart from "./components/RevenueTrendChart";
import TopSoldProducts from "./components/TopSoldProducts";
import HeaderLayout from "@/layouts/HeaderLayout";
import { useTranslation } from "@/shared/i18n/useTranslation";
import DefaultButton from "@/shared/components/DefaultButton";
import DatePicker from "@/shared/components/DatePicker";
import CustomerNotificationDialog from "./components/CustomerNotificationDialog";
import OrderDetailsDialog from "@/features/orders/components/OrderDetailsDialog";
import { mapOrder } from "@/features/orders/utils/orderMappers";
import type { Order } from "@/features/orders/types";
import PosViewDashboard from "./components/PosViewDashboard";
import DailyProductsSold, { type DailyProduct } from "./components/DailyProductsSold";

interface DashboardOrderRecord {
  _id?: string;
  id?: string;
  orderId?: string;
  customer?: string | { name?: string };
  customerId?: { name?: string };
  customerName?: string;
  total?: number;
  createdAt?: string;
  status?: string;
  type?: string;
  source?: string;
}

interface DashboardOrderResponse extends DashboardOrderRecord {
  data?: DashboardOrderRecord;
  order?: DashboardOrderRecord;
}

const getDashboardErrorMessage = (error: unknown, fallback: string) => {
  if (axios.isAxiosError<{ message?: string; error?: string }>(error)) {
    return (
      error.response?.data?.message ??
      error.response?.data?.error ??
      error.message
    );
  }
  return error instanceof Error ? error.message : fallback;
};

const getTodayDateString = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const getSevenDaysAgoDateString = () => {
  const d = new Date();
  d.setDate(d.getDate() - 7);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const mapOrderStatus = (s: string): LiveOrder["status"] => {
  switch ((s ?? "").toLowerCase()) {
    case "confirmed":
      return "Confirmed";
    case "preparing":
      return "Preparing";
    case "delivered":
    case "completed":
    case "served":
      return "Delivered";
    case "on the way":
    case "on_the_way":
    case "ready":
      return "On The Way";
    case "cancelled":
    case "canceled":
      return "Cancelled";
    default:
      return "Pending";
  }
};

// `type` (dine_in/takeaway/delivery) is the fulfillment method, whereas
// `source` (pos/application/call) indicates where the order originated.
// For incoming orders from "call" or "application", we display the source
// ("Call" or "Application"). For POS orders, we display the fulfillment
// type ("Takeaway" or "Dine In").
const mapOrderType = (t: string, source?: string): LiveOrder["orderType"] => {
  const s = (source ?? "").toLowerCase();
  if (s.startsWith("call")) return "Call";
  if (s.startsWith("app")) return "Application";
  const type = (t ?? "").toLowerCase().replace(/[-_]/g, " ");
  if (type.includes("takeaway") || type.includes("take out") || type.includes("takeout")) return "Takeaway";
  if (type.includes("delivery")) return "Delivery";
  return "Dine In";
};

const DashboardPage = () => {
  const { t } = useTranslation();
  const [metrics, setMetrics] = useState<DashboardMetric[]>([]);
  const [revenueTrend, setRevenueTrend] = useState<RevenuePoint[]>([]);
  const [topProducts, setTopProducts] = useState<SoldProduct[]>([]);
  const [dailyProducts, setDailyProducts] = useState<DailyProduct[]>([]);
  const [dailyProductSummary, setDailyProductSummary] = useState<{
    totalUnits?: number;
    totalProducts?: number;
  }>({});
  const [liveOrders, setLiveOrders] = useState<LiveOrder[]>([]);
  const [rawOrdersMap, setRawOrdersMap] = useState<
    Map<string, DashboardOrderRecord>
  >(new Map());
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [isOrderDetailsOpen, setIsOrderDetailsOpen] = useState(false);

  const [indicators, setIndicators] = useState<PerformanceIndicator[]>([]);
  const [posRevenuePercent, setPosRevenuePercent] = useState(0);
  const [dateRange, setDateRange] = useState({
    from: getSevenDaysAgoDateString(),
    to: getTodayDateString(),
  });
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isPosView, setIsPosView] = useState(() => {
    return localStorage.getItem("patria_dashboard_view") === "pos";
  });

  const handleToggleView = () => {
    setIsPosView((prev) => {
      const next = !prev;
      localStorage.setItem("patria_dashboard_view", next ? "pos" : "admin");
      return next;
    });
  };
  const [posSummary, setPosSummary] = useState<{
    totalOrders?: number;
    totalRevenue?: number;
    openShifts?: number;
    staffCount?: number;
  }>({});

  const fetchLiveOrders = useCallback(async () => {
    try {
      const ordersRes = await api.get<{
        data?: DashboardOrderRecord[];
        orders?: DashboardOrderRecord[];
      }>("/orders", {
        params: { limit: 6 },
      });

      const rawOrders =
        ordersRes.data.data ?? ordersRes.data.orders ?? [];
      const ordersMap = new Map<string, DashboardOrderRecord>();

      const live: LiveOrder[] = rawOrders.map((o) => {
        const idKey = String(o.orderId || o._id || o.id);
        ordersMap.set(idKey, o);
        if (o._id) ordersMap.set(String(o._id), o);
        if (o.orderId) ordersMap.set(String(o.orderId), o);

        const customerName =
          typeof o.customer === "string"
            ? o.customer
            : o.customer?.name ??
              o.customerId?.name ??
              o.customerName ??
              "Walk-in";
        return {
          id: idKey,
          customer: customerName,
          initials: customerName.charAt(0).toUpperCase(),
          amount: o.total ?? 0,
          time: o.createdAt
            ? new Date(o.createdAt).toLocaleTimeString("en-US", {
                hour: "numeric",
                minute: "2-digit",
                hour12: true,
              })
            : "--",
          status: mapOrderStatus(o.status ?? ""),
          orderType: mapOrderType(o.type ?? "", o.source),
        };
      });

      setRawOrdersMap((prev) => {
        const next = new Map(prev);
        ordersMap.forEach((v, k) => next.set(k, v));
        return next;
      });
      setLiveOrders(live);
    } catch (error) {
      showErrorToast(getDashboardErrorMessage(error, "Failed to load recent orders"));
    }
  }, []);

  useEffect(() => {
    const load = async () => {
      setIsLoading(true);
      try {
        const [overview] = await Promise.all([
          getDashboardOverview({ from: dateRange.from, to: dateRange.to }),
          fetchLiveOrders(),
        ]);

        const ov = overview;
        const summary = ov.summary ?? {};
        const trends = ov.trends ?? {};

        const toTrend = (percent: number | undefined) => {
          if (percent == null) return undefined;
          return {
            value: `${percent > 0 ? "+" : ""}${percent}%`,
            tone: (percent > 0 ? "positive" : percent < 0 ? "negative" : "neutral") as
              | "positive"
              | "negative"
              | "neutral",
          };
        };

        setMetrics([
          {
            id: "revenue",
            title: "Total Revenue",
            value: (summary.totalRevenue ?? 0).toLocaleString(undefined, {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            }),
            icon: TrendingUp,
            iconColor: "text-primary",
            badgeColor: "bg-[#F5F0EA]",
            trend: toTrend(trends.revenueChangePercent),
          },
          {
            id: "orders",
            title: "Total Orders",
            value: summary.totalOrders ?? 0,
            icon: ShoppingBag,
            iconColor: "text-[#155DFC]",
            badgeColor: "bg-[#DBEAFE]",
            trend: toTrend(trends.ordersChangePercent),
          },
          {
            id: "products",
            title: "Total Products",
            value: ov.productCount ?? 0,
            icon: Coffee,
            iconColor: "text-[#C7861E]",
            badgeColor: "bg-[#FFF0D7]",
          },
          {
            id: "offers",
            title: "Active Offers",
            value: ov.offerCount ?? 0,
            icon: Tag,
            iconColor: "text-[#059B5A]",
            badgeColor: "bg-[#E2F4ED]",
          },
        ]);

        const dailyRevenue: RevenuePoint[] = (ov.dailyRevenue ?? []).map(
          (d: { _id: string; revenue: number }) => ({
            day: new Date(d._id).toLocaleDateString("en-US", { weekday: "short" }),
            value: d.revenue,
          }),
        );
        setRevenueTrend(dailyRevenue);

        const products: SoldProduct[] = (ov.topProducts ?? [])
          .slice(0, 5)
          .map((p: { name: string; quantity: number }, idx: number) => ({
            id: String(idx),
            rank: String(idx + 1).padStart(2, "0"),
            name: p.name,
            units: p.quantity,
          }));
        setTopProducts(products);
        const dailyProductRows: DailyProduct[] = (ov.topProducts ?? []).map(
          (p: { _id?: string; id?: string; name: string; quantity: number; revenue?: number }, idx: number) => ({
            id: p._id ?? p.id ?? `${p.name}-${idx}`,
            name: p.name,
            quantity: p.quantity ?? 0,
            revenue: p.revenue ?? 0,
          }),
        );
        setDailyProducts(dailyProductRows);
        setDailyProductSummary({
          totalUnits: dailyProductRows.reduce((total, product) => total + product.quantity, 0),
          totalProducts: dailyProductRows.length,
        });

        setIndicators([
          {
            id: "staff",
            label: "Active Staff",
            value: ov.staffCount ?? 0,
            icon: Users,
            tone: "gold",
          },
          {
            id: "register",
            label: "Open Register",
            value: ov.openShifts ?? 0,
            icon: Wallet,
            tone: "red",
          },
          {
            id: "pending-dine-in",
            // Dine-in orders started at the POS (a table) but not yet
            // sent/paid — same definition the POS "Pending orders
            // (Dine-in)" dialog uses.
            label: "Pending Dine-In Orders",
            value: ov.pendingDineInOrders ?? 0,
            icon: Clock,
            tone: "green",
          },
          {
            id: "pos",
            // "POs" (Purchase Orders) reads too easily as "POS" at a
            // glance — spell it out so it's never mistaken for pending
            // orders in the POS module. (A later merge briefly pointed
            // this tile's value at pendingDineInOrders instead of
            // pendingPOs, which is exactly that mixup — restored.)
            label: "Pending Purchase Orders",
            value: ov.pendingPOs ?? 0,
            icon: ShoppingBag,
            tone: "blue",
          },
          {
            id: "restock",
            label: "Restock Warnings",
            value: ov.restockWarnings ?? 0,
            icon: DollarSign,
            tone: "amber",
          },
        ]);

        setPosRevenuePercent(ov.posRevenuePercent ?? 0);

        setPosSummary({
          totalOrders: summary.totalOrders,
          totalRevenue: summary.totalRevenue,
          openShifts: ov.openShifts ?? 0,
          staffCount: ov.staffCount ?? 0,
        });
      } catch (error) {
        showErrorToast(getDashboardErrorMessage(error, "Failed to load dashboard"));
      } finally {
        setIsLoading(false);
      }
    };

    load();
  }, [dateRange.from, dateRange.to, fetchLiveOrders]);

  // Real-time socket updates for Live Order Stream
  useEffect(() => {
    const socket = getSocket();

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const handleUpdate = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        fetchLiveOrders();
      }, 300);
    };

    socket.on("connect", handleUpdate);
    socket.on("newOrder", handleUpdate);
    socket.on("orderUpdated", handleUpdate);
    socket.on("orderDiscountUpdated", handleUpdate);

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      socket.off("connect", handleUpdate);
      socket.off("newOrder", handleUpdate);
      socket.off("orderUpdated", handleUpdate);
      socket.off("orderDiscountUpdated", handleUpdate);
    };
  }, [fetchLiveOrders]);

  const handleOrderClick = async (orderId: string) => {
    const cachedRaw = rawOrdersMap.get(String(orderId));
    if (cachedRaw) {
      setSelectedOrder(mapOrder(cachedRaw));
      setIsOrderDetailsOpen(true);
      return;
    }

    try {
      const res = await api.get<DashboardOrderResponse>(`/orders/${orderId}`);
      const fetchedRaw = res.data?.data || res.data?.order || res.data;
      if (fetchedRaw) {
        setSelectedOrder(mapOrder(fetchedRaw));
        setIsOrderDetailsOpen(true);
      }
    } catch (error) {
      showErrorToast(getDashboardErrorMessage(error, "Failed to load order details"));
    }
  };

  const today = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] w-full items-center justify-center animate-in fade-in-50 duration-300">
        <LayoutDashboard className="size-16 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6 animate-in fade-in-50 duration-300">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mb-5 sm:mb-7">
        <HeaderLayout
          title={`${t("Welcome back")}, ${t("Admin")}`}
          description={`${t("Real-time business performance metrics")} — ${today || DASHBOARD_DATE}`}
          className="mb-0"
        />
        <div className="flex items-center gap-2.5 sm:gap-3.5 flex-wrap sm:flex-nowrap">
          {!isPosView && (
            <>
              <div className="flex h-12 sm:h-14 items-center rounded-[5px] border border-[#E1E1E5] bg-white px-3.5 sm:px-4 text-[14px] shrink-0 transition-all duration-200 hover:border-[#8F6900]/40 hover:shadow-2xs">
                <DatePicker
                  value={dateRange.from}
                  onChange={(from) => setDateRange((prev) => ({ ...prev, from }))}
                  placeholder={t("From")}
                  popoverPlacement="bottom-right"
                  withBackdrop
                  buttonClassName="border-0 bg-transparent h-auto p-0 shadow-none hover:bg-transparent text-[14px] font-semibold text-[#28293D] cursor-pointer w-auto inline-flex gap-1.5 [&>svg]:size-4.5 [&>svg]:text-primary transition-opacity hover:opacity-80 active:scale-95"
                />
                <span className="mx-2 h-4 w-px bg-[#E1E1E5]" />
                <DatePicker
                  value={dateRange.to}
                  onChange={(to) => setDateRange((prev) => ({ ...prev, to }))}
                  placeholder={t("To")}
                  popoverPlacement="bottom-right"
                  minDate={dateRange.from || undefined}
                  withBackdrop
                  buttonClassName="border-0 bg-transparent h-auto p-0 shadow-none hover:bg-transparent text-[14px] font-semibold text-[#28293D] cursor-pointer w-auto inline-flex gap-1.5 [&>svg]:size-4.5 [&>svg]:text-primary transition-opacity hover:opacity-80 active:scale-95"
                />
              </div>

              <DefaultButton
                data={{
                  buttonText: t("Customer Notification"),
                  onClick: () => setIsNotificationOpen(true),
                  icon: <Bell className="size-4 text-white transition-transform duration-200 ease-out group-hover:rotate-12 group-hover:scale-110 group-hover:animate-bell-ring" />,
                  className: "group h-12 sm:h-14 px-3.5 sm:px-4.5 text-xs sm:text-sm font-semibold shrink-0 whitespace-nowrap transition-all duration-200 hover:shadow-xs active:scale-[0.98]",
                }}
              />
            </>
          )}

          {/* POS View / Admin View toggle */}
          {isPosView && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="size-14 p-4 bg-[#F5F0EA] rounded-lg inline-flex justify-center items-center gap-3 cursor-pointer shrink-0 transition-all duration-200 ease-out hover:bg-[#EFEAE2] active:scale-90 group"
              title={t("Refresh")}
            >
              <div className="size-7 relative flex items-center justify-center">
                <RefreshCw className="size-6 text-[#8F6900] transition-transform duration-500 ease-out group-hover:rotate-180 group-active:rotate-360" />
              </div>
            </button>
          )}

          <DefaultButton
            data={{
              buttonText: isPosView ? t("Admin View") : t("POS View"),
              onClick: handleToggleView,
              className:
                "border-0 bg-[#F5F0EA] text-primary hover:bg-[#F5F0EA] hover:text-primary shadow-none cursor-pointer transition-all duration-200 hover:shadow-xs active:scale-[0.98]",
            }}
          />
        </div>
      </div>

      <CustomerNotificationDialog
        open={isNotificationOpen}
        onOpenChange={setIsNotificationOpen}
      />

      <OrderDetailsDialog
        open={isOrderDetailsOpen}
        order={selectedOrder}
        onOpenChange={setIsOrderDetailsOpen}
        onOrderUpdated={(updated) => setSelectedOrder(updated)}
      />

      {isPosView ? (
        <PosViewDashboard
          orders={liveOrders}
          onOrderClick={handleOrderClick}
          summary={posSummary}
          dailyProducts={dailyProducts}
          dailyProductSummary={dailyProductSummary}
          dailyProductsDate={dateRange.to}
        />
      ) : (
        <>
          <DashboardMetrics metrics={metrics} />

          <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-[1.6fr_1fr]">
            <RevenueTrendChart data={revenueTrend} />
            <PerformanceIndicators
              indicators={indicators}
              posRevenuePercent={posRevenuePercent}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-[1fr_1.4fr]">
            <TopSoldProducts products={topProducts} />
            <LiveOrderStream orders={liveOrders} onOrderClick={handleOrderClick} />
          </div>

          <DailyProductsSold
            products={dailyProducts}
            date={dateRange.to}
            totalUnits={dailyProductSummary.totalUnits}
            totalProducts={dailyProductSummary.totalProducts}
          />
        </>
      )}
    </div>
  );
};

export default DashboardPage;
