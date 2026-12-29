import { useCallback, useEffect, useRef, useState } from "react";
import { Clock3, Search } from "lucide-react";

import { Button } from "@/shared/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/shared/components/ui/dialog";
import { useTranslation } from "@/shared/i18n/useTranslation";
import { type PendingOrder, extractCleanItemNotes } from "../types";
import { api } from "@/config/api";
import { getSocket } from "@/shared/lib/socket";

type PendingOrdersDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectOrder: (order: PendingOrder) => void;
  onNewOrder: () => void;
};

const PendingOrdersDialog = ({
  open,
  onOpenChange,
  onSelectOrder,
  onNewOrder,
}: PendingOrdersDialogProps) => {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [orders, setOrders] = useState<PendingOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const limit = 50;
      const rawOrders: any[] = [];
      let totalPages = 1;
      for (let page = 1; page <= totalPages; page += 1) {
        const res = await api.get("/orders", {
          // `status: "pending"` is the order's workflow stage, not its
          // payment. Kitchen processing can advance that status while the
          // order is still unpaid, so paymentStatus is the pending criterion.
          params: {
            source: "pos",
            paymentStatus: "pending",
            type: "dine_in",
            page,
            limit,
          },
        });
        const raw: unknown = res.data?.data ?? res.data?.orders;
        if (!Array.isArray(raw)) {
          throw new Error("Pending orders response did not contain a list");
        }
        rawOrders.push(...raw);
        const reportedPages = Number(res.data?.pagination?.pages ?? 1);
        if (page === 1 && Number.isFinite(reportedPages) && reportedPages > 0) {
          totalPages = reportedPages;
        }
      }

      const mapped: PendingOrder[] = rawOrders.map((o) => {
        const items = (o.items || []).map((item: any) => {
          const extras = (item.selectedExtras || []).map((e: any) => ({
            id: e._id || e.id || String(Math.random()),
            name: e.name || "",
            price: Number(e.price) || 0,
            selected: true,
          }));
          // item.price is the stored per-unit price, which already has
          // every selected extra folded in (see PosPage.formatOrderItems)
          // — the rest of the cart (computeTotals, lineUnitPrice,
          // formatOrderItems itself) all assume CartItem.unitPrice is the
          // BASE price only and add `extras` back on top separately.
          // Loading it in verbatim double-counted every extra: once
          // inside this already-inclusive unitPrice, and again from the
          // carried-over `extras` array — visible on receipts as a
          // "Subtotal" that silently already contains the "Extras" line
          // added right under it.
          const extrasPerUnit = extras.reduce(
            (sum: number, extra: any) => sum + extra.price,
            0,
          );
          const rawUnitPrice = item.price || item.productId?.price || 0;
          return {
            productId:
              item.productId?._id ||
              item.product?._id ||
              String(item.productId || ""),
            name:
              item.productId?.name ||
              item.product?.name ||
              item.name ||
              "Unknown",
            qty: item.quantity || 1,
            unitPrice: Math.max(0, rawUnitPrice - extrasPerUnit),
            instructions: extractCleanItemNotes(
              item.notes || item.instructions,
              (item.selectedVariants || []).map((v: any) => ({
                group: v.group || v.groupName || "",
                option: v.option || v.optionName || "",
              })),
            ),
            extras,
            variants: (item.selectedVariants || []).map((v: any) => ({
              name: v.group || v.groupName || "",
              option: v.option || v.optionName || "",
              price: Number(v.priceAdjustment || v.price || 0),
            })),
            excludedIngredients: Array.isArray(item.excludedIngredients)
              ? item.excludedIngredients
              : [],
          };
        });

        const subtotal = items.reduce(
          (sum: number, item: any) => sum + item.unitPrice * item.qty,
          0,
        );
        const extrasTotal = items.reduce(
          (sum: number, item: any) =>
            sum +
            item.extras.reduce(
              (extraSum: number, extra: any) =>
                extraSum + (extra.selected ? extra.price : 0),
              0,
            ) *
              item.qty,
          0,
        );
        const discountAmt = Number(o.discountAmount || o.discount || 0);
        const discountVal = Number(o.discountValue || 0);
        const serverTotal = Number(o.total);

        const preTax = subtotal + extrasTotal;
        const tax = preTax * 0.14;
        const gross = preTax + tax;
        const fallbackTotal = Math.max(0, gross - discountAmt);

        // Server order.total is the authoritative total when present
        const finalTotal =
          Number.isFinite(serverTotal) && serverTotal > 0
            ? serverTotal
            : fallbackTotal;

        return {
          id: o._id,
          table:
            o.address ||
            o.customer?.address ||
            (o.tableNumber ? `Table ${o.tableNumber}` : "?"),
          itemCount: o.items?.length ?? 0,
          time: o.createdAt
            ? new Date(o.createdAt).toLocaleTimeString("en-US", {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              })
            : "--",
          total: finalTotal,
          discount: discountAmt,
          discountAmount: discountAmt,
          discountValue: discountVal,
          discountReason:
            o.discountReason || (discountVal > 0 ? `${discountVal}%` : undefined),
          gross: Number(o.gross) || gross,
          subtotal: Number(o.subtotal) || subtotal,
          tax: Number(o.tax) || tax,
          guestCount: o.guestCount ?? o.customerCount ?? o.numberOfCustomers,
          customerCount: o.customerCount ?? o.guestCount,
          customerName: o.customerName || o.customer?.name,
          customerPhone: o.customerPhone || o.customer?.phone,
          customerId:
            (typeof o.customerId === "object"
              ? o.customerId?._id || o.customerId?.id
              : o.customerId) ||
            o.customer?._id ||
            o.customer?.id ||
            undefined,
          notes: o.notes || o.note,
          items,
        };
      });
      setOrders(mapped);
    } catch {
      setOrders([]);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const debouncedFetchOrders = useCallback(() => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      fetchOrders();
    }, 300);
  }, [fetchOrders]);

  useEffect(() => {
    if (!open) return;
    setSearch("");
    fetchOrders();

    const socket = getSocket();
    const handleUpdate = () => {
      debouncedFetchOrders();
    };

    socket.on("connect", handleUpdate);
    socket.on("newOrder", handleUpdate);
    socket.on("orderUpdated", handleUpdate);
    socket.on("orderPaid", handleUpdate);
    socket.on("orderCancelled", handleUpdate);
    socket.on("orderDiscountUpdated", handleUpdate);
    socket.on("tableUpdated", handleUpdate);
    socket.on("tableStatusUpdated", handleUpdate);

    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      socket.off("connect", handleUpdate);
      socket.off("newOrder", handleUpdate);
      socket.off("orderUpdated", handleUpdate);
      socket.off("orderPaid", handleUpdate);
      socket.off("orderCancelled", handleUpdate);
      socket.off("orderDiscountUpdated", handleUpdate);
      socket.off("tableUpdated", handleUpdate);
      socket.off("tableStatusUpdated", handleUpdate);
    };
  }, [open, fetchOrders, debouncedFetchOrders]);

  const query = search.trim().toLowerCase();
  const filtered = query
    ? orders.filter((order) => order.table.toLowerCase().includes(query))
    : orders;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="w-[696px] max-w-[calc(100%-2rem)] gap-8 rounded-[12px] border border-[#CACBD4] bg-white p-6 shadow-xl sm:max-w-[696px]"
      >
        <DialogHeader className="p-0">
          <DialogTitle className="text-[24px] font-semibold tracking-[0.48px] text-black">
            {t("Pending orders")} ({t("Dine-in")})
          </DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-6">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute start-3.5 size-5 text-[#8B8B8B]" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("Search table...")}
              className="h-[50px] w-full rounded-[8px] border border-[#CACBD4] bg-white ps-11 pe-3.5 text-[16px] text-[#333333] placeholder:text-[#8B8B8B] outline-none focus:border-[#8F6900] focus:ring-0 focus-visible:ring-0 transition-colors"
            />
          </div>

          <div className="max-h-[480px] space-y-4 overflow-y-auto pe-1">
            {loading ? (
              <p className="py-8 text-center text-[14px] text-[#8B8B8B]">
                {t("Loading...")}
              </p>
            ) : loadError ? (
              <div className="py-8 text-center">
                <p className="mb-3 text-[14px] text-[#C90000]">
                  {t("Failed to load pending orders")}
                </p>
                <Button type="button" variant="outline" onClick={fetchOrders}>
                  {t("Retry")}
                </Button>
              </div>
            ) : filtered.length === 0 ? (
              <p className="py-8 text-center text-[14px] text-[#8B8B8B]">
                {t("No pending orders found")}
              </p>
            ) : (
              filtered.map((order) => (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => onSelectOrder(order)}
                  className="flex w-full flex-col gap-3 rounded-[16px] border border-[#E5E5E5] bg-[#FAFAF7] px-6 py-4 text-start transition-all duration-200 hover:border-[#8F6900] hover:shadow-xs active:scale-[0.99] cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-[14px] font-semibold tracking-[0.28px] text-black">
                      {order.table}
                    </p>
                    <span className="text-[16px] font-medium tracking-[0.32px] text-[#059B5A]">
                      EGP{" "}
                      <span className="font-bold">
                        {order.total.toFixed(2)}
                      </span>
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[12px]">
                    <span className="font-semibold tracking-[0.24px] text-[#595959]">
                      {order.itemCount} {t("Items")}
                    </span>
                    <span className="text-[#8B8B8B]">·</span>
                    <span className="flex items-center gap-1.5 font-medium tracking-[0.24px] text-[#595959]">
                      <Clock3 className="size-4 text-black" />
                      {order.time}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Separator Line & Footer */}
        <div className="w-full border-t border-[#CACBD4] pt-4">
          <div className="flex items-center justify-end gap-4">
            <Button
              type="button"
              variant="outline"
              className="h-[56px] px-[30px] py-4 rounded-[5px] border border-[#8F6900] bg-white text-[16px] font-semibold text-[#8F6900] transition-all duration-150 active:scale-[0.98] cursor-pointer"
              onClick={() => onOpenChange(false)}
            >
              {t("Cancel")}
            </Button>
            <Button
              type="button"
              className="h-[56px] px-[30px] py-4 rounded-[5px] bg-[#8F6900] text-[16px] font-semibold text-white transition-all duration-150 active:scale-[0.98] cursor-pointer"
              onClick={onNewOrder}
            >
              {t("New Order")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default PendingOrdersDialog;
