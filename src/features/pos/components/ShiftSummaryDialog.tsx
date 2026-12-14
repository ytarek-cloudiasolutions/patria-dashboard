import { useEffect, useState, useMemo } from "react";
import { Banknote, Bike, CreditCard, Tag } from "lucide-react";
import { api } from "@/config/api";

import { Button } from "@/shared/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/shared/components/ui/dialog";
import { useTranslation } from "@/shared/i18n/useTranslation";
import { showErrorToast } from "@/shared/utils/toast";
import type { PaymentMethod } from "../types";
import { formatEgp } from "../utils";

type ShiftOrder = { method: PaymentMethod; total: number };
type ShiftReportData = Record<string, unknown>;

type ShiftSummaryDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  shiftOrders?: ShiftOrder[];
  shiftId?: string | null;
  closedShift?: ShiftReportData | null;
};

const isRecord = (value: unknown): value is ShiftReportData =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const getAmount = (...values: unknown[]) => {
  for (const value of values) {
    if (value === undefined || value === null || value === "") continue;
    const amount = Number(value);
    if (Number.isFinite(amount)) return amount;
  }
  return 0;
};

const methodIcons: Record<PaymentMethod, typeof Banknote> = {
  cash: Banknote,
  card: CreditCard,
  instapay: CreditCard,
  mix: Banknote,
};

const METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Cash",
  card: "Visa/Card",
  instapay: "Instapay",
  mix: "Mix",
};

const ShiftSummaryDialog = ({
  open,
  onOpenChange,
  shiftOrders = [],
  shiftId,
  closedShift,
}: ShiftSummaryDialogProps) => {
  const { t } = useTranslation();
  const [reportData, setReportData] = useState<ShiftReportData | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;

    const closedShiftId = closedShift?._id ?? closedShift?.id;
    const idToFetch =
      shiftId ||
      (typeof closedShiftId === "string" ? closedShiftId : undefined);
    if (!idToFetch) {
      return;
    }

    let active = true;
    setLoading(true);
    api
      .get(`/pos/shifts/${idToFetch}/report`)
      .then((res) => {
        const report: unknown =
          res.data?.data?.report ||
          res.data?.report ||
          res.data?.data ||
          res.data;
        if (active) setReportData(isRecord(report) ? report : null);
      })
      .catch((error) => {
        if (!active) return;
        setReportData(closedShift || null);
        showErrorToast(
          error?.response?.data?.message || t("Failed to load shift summary"),
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, shiftId, closedShift, t]);

  const summary = useMemo(() => {
    const shiftReport = reportData ?? closedShift;
    const totals: Record<PaymentMethod, number> = {
      cash: 0,
      card: 0,
      instapay: 0,
      mix: 0,
    };

    if (shiftReport) {
      const orderIds = shiftReport.orderIds;
      const orderCount = getAmount(
        shiftReport.orderCount,
        shiftReport.totalOrders,
        Array.isArray(orderIds) ? orderIds.length : 0,
      );
      totals.cash = getAmount(shiftReport.cashTotal, shiftReport.cash);
      totals.card = getAmount(shiftReport.cardTotal, shiftReport.card);
      totals.instapay = getAmount(
        shiftReport.instapayTotal,
        shiftReport.onlineTotal,
        shiftReport.instapay,
      );
      totals.mix = getAmount(shiftReport.mixTotal, shiftReport.mix);
      const openingBalance = getAmount(shiftReport.openingBalance);

      return {
        totals,
        orderCount,
        grandTotal: getAmount(
          shiftReport.totalRevenue,
          shiftReport.revenue,
          shiftReport.closingBalance,
        ),
        totalDiscount: getAmount(
          shiftReport.totalDiscount,
          shiftReport.totalDiscounts,
          shiftReport.discountTotal,
        ),
        deliveryTotal: getAmount(
          shiftReport.deliveryTotal,
          shiftReport.totalDelivery,
          shiftReport.deliveryRevenue,
        ),
        expectedCash: getAmount(
          shiftReport.expectedCashInDrawer,
          openingBalance + totals.cash,
        ),
      };
    }

    let grandTotal = 0;
    for (const order of shiftOrders) {
      totals[order.method] += order.total;
      grandTotal += order.total;
    }
    return {
      totals,
      grandTotal,
      orderCount: shiftOrders.length,
      totalDiscount: 0,
      deliveryTotal: 0,
      expectedCash: totals.cash,
    };
  }, [closedShift, reportData, shiftOrders]);

  const summaryCards = [
    ...(["cash", "card", "mix", "instapay"] as PaymentMethod[]).map((method) => ({
      key: method,
      label: METHOD_LABELS[method],
      amount: summary.totals[method],
      Icon: methodIcons[method],
    })),
    {
      key: "discounts",
      label: "Total Discounts",
      amount: summary.totalDiscount,
      Icon: Tag,
    },
    {
      key: "delivery",
      label: "Total Delivery (App & Call)",
      amount: summary.deliveryTotal,
      Icon: Bike,
    },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="w-[529px] max-w-[calc(100%-2rem)] gap-8 rounded-[12px] border border-[#CACBD4] bg-white p-6 shadow-xl sm:max-w-[529px]"
      >
        <DialogHeader className="p-0">
          <DialogTitle className="text-[24px] font-semibold tracking-[0.48px] text-black">
            {t("Shift Summary")}
          </DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-6">
          <div className="flex items-center justify-between rounded-[16px] border border-[#CACBD4] bg-[#FAFAF7] px-6 py-4">
            <div className="flex flex-col gap-1">
              <p className="text-[11px] font-semibold leading-[11.77px] tracking-[0.22px] text-black">
                {t("Number of Orders")}
              </p>
              <p className="text-[24px] font-bold leading-[33.60px] tracking-[0.48px] text-black">
                {loading ? "..." : summary.orderCount}
              </p>
            </div>
            <div className="flex flex-col gap-1 text-end">
              <p className="text-[11px] font-semibold leading-[11.77px] tracking-[0.22px] text-black">
                {t("Total")}
              </p>
              <p className="text-[24px] font-bold leading-[33.60px] tracking-[0.48px] text-[#059B5A]">
                {loading ? "..." : formatEgp(summary.grandTotal)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6">
            {summaryCards.map(({ key, label, amount, Icon }) => (
              <div
                key={key}
                className="flex min-h-[146px] flex-col items-center justify-center gap-2 rounded-[5px] border-2 border-[#E5E5E5] bg-[#FAFAF7] px-3 py-6 text-center"
              >
                {key === "instapay" ? (
                  <span className="text-[12px] font-black italic tracking-[-0.8px] text-[#8F36A8]">
                    INSTAPAY
                  </span>
                ) : (
                  <Icon className="size-6 text-black" aria-hidden="true" />
                )}
                <div className="flex flex-col items-center gap-1">
                  <p className="text-[12px] font-medium leading-[12.84px] tracking-[0.24px] text-[#595959]">
                    {t(label)}
                  </p>
                  <p className="text-[14px] font-semibold leading-[19.60px] tracking-[0.28px] text-black">
                    {loading ? "..." : formatEgp(amount)}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="flex min-h-[50px] items-center justify-between gap-3 rounded-[12px] border-[1.25px] border-dashed border-[#8F6900] bg-[#F5F0EA] px-3 py-2 text-[#8F6900]">
            <span className="text-[14px] font-semibold leading-[1.1]">
              {t("Expected cash in the register")}
            </span>
            <span className="shrink-0 text-[14px] font-semibold">
              {loading ? "..." : formatEgp(summary.expectedCash)}
            </span>
          </div>
        </div>

        <div className="w-full border-t border-[#CACBD4] pt-4">
          <div className="flex items-center justify-end">
            <Button
              type="button"
              variant="outline"
              className="h-[56px] cursor-pointer rounded-[5px] border border-[#8F6900] bg-white px-[30px] py-4 text-[16px] font-semibold text-[#8F6900] transition-all duration-150 active:scale-[0.98]"
              onClick={() => {
                setReportData(null);
                onOpenChange(false);
              }}
            >
              {t("Cancel")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ShiftSummaryDialog;
