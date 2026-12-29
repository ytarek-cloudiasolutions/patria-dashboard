import { useEffect, useState } from "react";
import {
  FileDown,
  Coffee,
  ShoppingBag,
  Bike,
  Phone,
  Info,
  DollarSign,
  Banknote,
  CreditCard,
} from "lucide-react";
import { useTranslation } from "@/shared/i18n/useTranslation";
import OverviewCard from "@/shared/components/OverviewCard";
import DefaultButton from "@/shared/components/DefaultButton";
import DropdownSelect from "@/shared/components/DropdownSelect";
import { api } from "@/config/api";
import { showErrorToast } from "@/shared/utils/toast";
import type { OrderType } from "../types";
import ReportOrderDetailsDialog, {
  type ReportOrder,
} from "./ReportOrderDetailsDialog";

const TH = "px-4 py-3.5 text-[13px] font-semibold text-[#28293D]";
const TD = "px-4 py-4 text-[14px] text-[#28293D]";

const ORDER_TYPES: { value: OrderType; label: string }[] = [
  { value: "All Types", label: "All Types" },
  { value: "Dine-In", label: "Dine-In" },
  { value: "Takeaway", label: "Takeaway" },
  { value: "Delivery", label: "Delivery" },
  { value: "Call", label: "Call" },
];

interface OrderSummary {
  totalRevenue: number;
  totalOrders: number;
  cash: number;
  cards: number;
}

interface OrderRow {
  id: string;
  orderId: string;
  date: string;
  type: string;
  status: string;
  total: number;
  payment: string;
  itemsCount: number;
  customerName?: string;
}

const STATUS_STYLES: Record<string, string> = {
  Pending: "bg-[rgba(254,154,0,0.1)] text-[#C7861E] border border-[#C7861E]",
  Preparing: "bg-[#F5F0EA] text-[#8F6900] border border-[#725400]",
  Confirmed: "bg-[#E2F4ED] text-[#059B5A] border border-[#059B5A]",
  "On The Way": "bg-[#F3E9FA] text-[#7E00D7] border border-[#7E00D7]",
  Delivered: "bg-[#E2F4ED] text-[#059B5A] border border-[#059B5A]",
  Cancelled: "bg-[#C90000] text-white border border-[#C90000]",
};

const formatDate = (dateStr: string) => {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return dateStr;
  const d = date.toLocaleDateString("en-US", {
    month: "numeric",
    day: "numeric",
    year: "numeric",
  });
  const t = date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
  return `${d},\n${t}`;
};

const TypeIcon = ({ type }: { type: string }) => {
  const normalized = type?.toLowerCase() || "";
  if (normalized.includes("dine")) return <Coffee className="size-4 text-[#595959]" />;
  if (normalized.includes("take")) return <ShoppingBag className="size-4 text-[#595959]" />;
  if (normalized.includes("deliv")) return <Bike className="size-4 text-[#595959]" />;
  if (normalized.includes("call")) return <Phone className="size-4 text-[#595959]" />;
  return <ShoppingBag className="size-4 text-[#595959]" />;
};

interface OrdersReportTabProps {
  fromDate: string;
  toDate: string;
  orderType: OrderType;
  onOrderTypeChange?: (type: OrderType) => void;
  onDropdownOpenChange?: (open: boolean) => void;
  onInitialLoadComplete?: () => void;
}

const OrdersReportTab = ({
  fromDate,
  toDate,
  orderType,
  onOrderTypeChange,
  onDropdownOpenChange,
  onInitialLoadComplete,
}: OrdersReportTabProps) => {
  const { t } = useTranslation();
  const [summary, setSummary] = useState<OrderSummary | null>(null);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<ReportOrder | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);

  useEffect(() => {
    setLoading(true);
    const params: Record<string, string> = {};
    if (fromDate) params.from = fromDate;
    if (toDate) params.to = toDate;
    if (orderType !== "All Types") params.type = orderType;

    api
      .get("/reports/orders", { params })
      .then((res) => {
        const data = res.data?.data ?? res.data ?? {};
        setSummary(data.summary ?? null);
        setOrders(data.orders ?? []);
      })
      .catch((error) => {
        setSummary(null);
        setOrders([]);
        showErrorToast(
          error?.response?.data?.message || t("Failed to load orders report"),
        );
      })
      .finally(() => {
        setLoading(false);
        onInitialLoadComplete?.();
      });
  }, [fromDate, toDate, orderType, t]);

  const handleExportCSV = () => {
    if (orders.length === 0) return;
    const headers = [
      t("ID"),
      t("Date"),
      t("Type"),
      t("Status"),
      t("Total"),
      t("Payment"),
      t("Items"),
    ];
    const rows = orders.map((o) => [
      o.orderId,
      o.date,
      o.type,
      o.status,
      `EGP ${o.total.toFixed(2)}`,
      o.payment,
      String(o.itemsCount),
    ]);
    const csv = [headers, ...rows].map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "orders-report.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleOpenDetails = (row: OrderRow) => {
    setSelectedOrder(row);
    setIsDetailsOpen(true);
  };

  return (
    <>
      {/* KPI Summary Cards */}
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <OverviewCard
          data={{
            title: t("Total Revenue"),
            value: summary
              ? `EGP ${summary.totalRevenue.toLocaleString()}`
              : "—",
            badgeColor: "bg-[#F5F0EA]",
            iconColor: "text-primary",
            icon: <DollarSign className="size-5" />,
          }}
        />
        <OverviewCard
          data={{
            title: t("Total Orders"),
            value: summary ? String(summary.totalOrders) : "—",
            badgeColor: "bg-[#EDF4FB]",
            iconColor: "text-blue-500",
            icon: <ShoppingBag className="size-5" />,
          }}
        />
        <OverviewCard
          data={{
            title: t("Cash"),
            value: summary
              ? `EGP ${summary.cash.toLocaleString()}`
              : "—",
            badgeColor: "bg-[rgba(254,154,0,0.1)]",
            iconColor: "text-[#C7861E]",
            icon: <Banknote className="size-5" />,
          }}
        />
        <OverviewCard
          data={{
            title: t("Cards"),
            value: summary
              ? `EGP ${summary.cards.toLocaleString()}`
              : "—",
            badgeColor: "bg-[#F3E9FA]",
            iconColor: "text-[#9524E4]",
            icon: <CreditCard className="size-5" />,
          }}
        />
      </div>

      {/* Orders Table */}
      <div className="overflow-hidden rounded-[16px] border border-[#E5E5E5] bg-white shadow-xs transition-shadow duration-200 hover:shadow-md">
        {/* Table Header */}
        <div className="flex flex-col gap-3 px-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <span className="text-[18px] font-bold text-[#333333]">
            {t("Order Details")}
          </span>
          <div className="flex items-center gap-3">
            <DropdownSelect
              options={ORDER_TYPES.map((opt) => ({
                value: opt.value,
                label: t(opt.label),
              }))}
              selected={orderType}
              onSelect={(val) => onOrderTypeChange?.(val as OrderType)}
              onOpenChange={onDropdownOpenChange}
              className="h-[50px] w-[169px] md:w-[169px]"
              contentClassName="w-[169px] md:w-[169px]"
              align="start"
            />
            <DefaultButton
              data={{
                buttonText: t("Export CSV"),
                onClick: handleExportCSV,
                icon: <FileDown className="size-4.5 transition-transform duration-200 group-hover:translate-y-0.5" />,
                className: "group bg-primary text-white hover:bg-primary/90 transition-all duration-200 hover:shadow-xs active:scale-[0.98]",
              }}
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px]">
            <thead className="bg-[#F5F0EA]">
              <tr>
                <th className={`${TH} text-center`}>{t("ID")}</th>
                <th className={`${TH} text-center`}>{t("Date")}</th>
                <th className={`${TH} text-center`}>{t("Type")}</th>
                <th className={`${TH} text-center`}>{t("Status")}</th>
                <th className={`${TH} text-center`}>{t("Total")}</th>
                <th className={`${TH} text-center`}>{t("Payment")}</th>
                <th className={`${TH} text-center`}>{t("Items")}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 text-center text-[13px] text-[#8B8B8B] animate-in fade-in-50 duration-200"
                  >
                    {t("Loading...")}
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 text-center text-[13px] text-[#8B8B8B] animate-in fade-in-50 duration-200"
                  >
                    {t("No orders found")}
                  </td>
                </tr>
              ) : (
                orders.map((row) => (
                  <tr
                    key={row.id}
                    className="border-t border-[#E5E5E5] hover:bg-[#FAFAF7] transition-colors duration-150"
                  >
                    <td className={`${TD} font-bold text-[13px] text-center`}>
                      <button
                        type="button"
                        onClick={() => handleOpenDetails(row)}
                        className="group inline-flex cursor-pointer items-center gap-1.5 font-bold text-[#28293D] hover:text-primary transition-all duration-150 active:scale-95"
                      >
                        <span>#{row.orderId.replace(/^#/, "")}</span>
                        <Info className="size-4 text-[#000000] transition-transform duration-150 group-hover:scale-110" />
                      </button>
                    </td>
                    <td className={`${TD} text-center text-[#595959] text-[14px] whitespace-pre-line`}>
                      {formatDate(row.date)}
                    </td>
                    <td className={`${TD} text-center font-medium`}>
                      <div className="inline-flex items-center justify-center gap-1.5 text-[#28293D]">
                        <TypeIcon type={row.type} />
                        <span>{t(row.type)}</span>
                      </div>
                    </td>
                    <td className={`${TD} text-center`}>
                      <span
                        className={`inline-flex items-center rounded-[30px] px-3 py-1 text-[13px] font-medium ${
                          STATUS_STYLES[row.status] ??
                          "bg-gray-100 text-gray-600"
                        }`}
                      >
                        {t(row.status)}
                      </span>
                    </td>
                    <td className={`${TD} text-center font-bold`} dir="ltr">
                      EGP {row.total.toFixed(2)}
                    </td>
                    <td className={`${TD} text-center font-medium text-[#28293D]`}>
                      {t(row.payment)}
                    </td>
                    <td className={`${TD} text-center`}>
                      <button
                        type="button"
                        onClick={() => handleOpenDetails(row)}
                        className="group inline-flex cursor-pointer items-center gap-1.5 rounded-[8px] bg-[#F5F0EA] px-3 py-1 text-[12px] font-medium text-[#000000] hover:bg-[#EAE4DB] transition-all duration-150 active:scale-95"
                      >
                        <strong>{row.itemsCount}</strong>
                        <span>{t("Products")}</span>
                        <Info className="size-3.5 text-[#000000] transition-transform duration-150 group-hover:scale-110" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Report Order Details Dialog */}
      <ReportOrderDetailsDialog
        open={isDetailsOpen}
        order={selectedOrder}
        onOpenChange={setIsDetailsOpen}
      />
    </>
  );
};

export default OrdersReportTab;
