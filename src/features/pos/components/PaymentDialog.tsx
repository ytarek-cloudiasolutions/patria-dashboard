import { useEffect, useState } from "react";
import { Banknote, CreditCard, Smartphone, Tag, Clock, AlertCircle, CheckCircle2 } from "lucide-react";

import { Button } from "@/shared/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/shared/components/ui/dialog";
import { Input } from "@/shared/components/ui/input";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/shared/i18n/useTranslation";
import { showErrorToast, showSuccessToast } from "@/shared/utils/toast";
import type { PaymentMethod } from "../types";
import { useSelector } from "react-redux";
import { selectUserRole } from "@/features/auth/store/authSelectors";
import cashierDiscountsApi, {
  type DiscountApprovalRequestItem,
} from "@/features/offers/api/cashierDiscountsApi";
import { getSocket } from "@/shared/lib/socket";
import {
  subscribeDiscountEvents,
  broadcastDiscountEvent,
} from "@/features/offers/utils/discountSocketBus";
import { playNotificationSound } from "@/shared/lib/notificationSound";
import SelectDiscountOfferDialog, {
  type DiscountOfferItem,
} from "./SelectDiscountOfferDialog";
import DiscountApprovalRequestDialog from "./DiscountApprovalRequestDialog";
import AwaitingManagerApprovalDialog from "./AwaitingManagerApprovalDialog";
import { formatEgp } from "../utils";

const formatOfferValue = (
  value: number,
  discountType: "percentage" | "fixed",
) => (discountType === "fixed" ? formatEgp(value) : `${value}%`);

type PaymentDialogProps = {
  open: boolean;
  total: number;
  isLoading?: boolean;
  orderId?: string | null;
  onEnsureOrderId?: () => Promise<string | null>;
  onOpenChange: (open: boolean) => void;
  onDiscountApplied?: (discountInfo: {
    id?: string;
    name: string;
    discountType?: "percentage" | "fixed";
    value: number;
    amount: number;
    serverTotal?: number;
    serverGross?: number;
  } | null) => void;
  onConfirm: (
    method: PaymentMethod,
    discountInfo?: {
      id: string;
      name: string;
      discountType?: "percentage" | "fixed";
      value: number;
      discountAmount: number;
    }
  ) => void;
};

const paymentOptions: Array<{
  method: PaymentMethod;
  label: string;
  icon: typeof Banknote;
}> = [
    { method: "cash", label: "Cash", icon: Banknote },
    { method: "card", label: "Visa/Card", icon: CreditCard },
    { method: "instapay", label: "Instapay", icon: Smartphone },
    { method: "mix", label: "Mix", icon: Banknote },
  ];

const fieldLabel = "text-[16px] font-medium text-black";
const fieldInput =
  "h-[50px] rounded-[12px] border border-[#E5E5E5] bg-white p-3 text-[16px] font-normal text-[#333333] placeholder:text-[#8B8B8B] outline-none focus:border-[#8F6900] focus:ring-0 focus-visible:ring-0 transition-colors";

const PaymentDialog = ({
  open,
  total,
  isLoading = false,
  orderId,
  onEnsureOrderId,
  onOpenChange,
  onDiscountApplied,
  onConfirm,
}: PaymentDialogProps) => {
  const { t } = useTranslation();
  const userRole = useSelector(selectUserRole);
  const normalizedRole = userRole ? userRole.toLowerCase().replace(/[^a-z]/g, "") : "";
  const canApproveOrReject =
    normalizedRole === "admin" ||
    normalizedRole === "manager" ||
    normalizedRole === "superadmin";

  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [transactionRef, setTransactionRef] = useState("");
  const [cashAmount, setCashAmount] = useState("");
  const [cardAmount, setCardAmount] = useState("");

  // Cashier Discount states
  const [isSelectOfferOpen, setIsSelectOfferOpen] = useState(false);
  const [isApprovalRequestOpen, setIsApprovalRequestOpen] = useState(false);
  const [isAwaitingApprovalOpen, setIsAwaitingApprovalOpen] = useState(false);
  const [pendingApprovalOffer, setPendingApprovalOffer] =
    useState<DiscountOfferItem | null>(null);
  const [appliedDiscount, setAppliedDiscount] =
    useState<DiscountOfferItem | null>(null);
  const [serverDiscountOrder, setServerDiscountOrder] = useState<any | null>(null);
  const [requestId, setRequestId] = useState<string | null>(null);
  const [existingRequest, setExistingRequest] =
    useState<DiscountApprovalRequestItem | null>(null);
  const [isDiscountApiLoading, setIsDiscountApiLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMethod("cash");
    setTransactionRef("");
    setCashAmount("");
    setCardAmount("");
    setAppliedDiscount(null);
    setServerDiscountOrder(null);
    setPendingApprovalOffer(null);
    setExistingRequest(null);
    setRequestId(null);
    setIsSelectOfferOpen(false);
    setIsApprovalRequestOpen(false);
    setIsAwaitingApprovalOpen(false);
  }, [open]);

  // Check if loaded order has an active or resolved discount request
  useEffect(() => {
    if (!open || !orderId) return;

    let isMounted = true;

    const checkOrderDiscount = async () => {
      try {
        const requests = canApproveOrReject
          ? await cashierDiscountsApi.getDiscountRequests("pending")
          : await cashierDiscountsApi.getMyDiscountRequests();

        if (!isMounted) return;

        const match = requests.find((r) => {
          const reqOrderId =
            typeof r.orderId === "object"
              ? r.orderId?._id || r.orderId?.id || r.orderId?.orderId
              : r.orderId;
          return String(reqOrderId) === String(orderId);
        });

        if (match) {
          setExistingRequest(match);
          const matchedId = match._id || match.id || null;
          setRequestId(matchedId);

          const offerObj: DiscountOfferItem = {
            id: match.discountId || match.discount?._id || match.discount?.id || "",
            name: match.discountName || match.discount?.name || "Discount",
            discountType:
              match.discountType ||
              match.discount?.discountType ||
              "percentage",
            value: match.discountValue ?? match.discount?.value ?? 0,
            requiresApproval: true,
          };
          setPendingApprovalOffer(offerObj);

          if (match.status === "approved") {
            setAppliedDiscount(offerObj);
            try {
              const { getOrderById } = await import("@/features/orders/api/ordersApi");
              const orderData: any = await getOrderById(String(orderId));
              const o = orderData?.order || orderData?.data?.order || orderData?.data || orderData;
              if (o && isMounted) {
                setServerDiscountOrder(o);
                onDiscountApplied?.({
                  id: offerObj.id,
                  name: offerObj.name,
                  discountType: offerObj.discountType,
                  value: Number(o.discountValue) || offerObj.value || 0,
                  amount: Number(o.discountAmount || o.discount) || 0,
                  serverTotal: Number(o.total),
                  serverGross: Number(o.gross),
                });
              }
            } catch (e) {
              console.error("Failed to load order details for approved discount:", e);
            }
          } else if (match.status === "pending") {
            // Show Awaiting Manager Approval dialog until approved, rejected, or cancelled
            setIsAwaitingApprovalOpen(true);
          }
        } else if (orderId) {
          try {
            const { getOrderById } = await import("@/features/orders/api/ordersApi");
            const orderData: any = await getOrderById(String(orderId));
            const o = orderData?.order || orderData?.data?.order || orderData?.data || orderData;
            if (o && isMounted && (Number(o.discountAmount) > 0 || Number(o.discount) > 0)) {
              setServerDiscountOrder(o);
              const discObj = {
                id: o.discountId || "",
                name: o.discountReason?.replace(/^Cashier discount:\s*/i, "") || "Discount",
                discountType: o.discountType === "fixed" ? "fixed" as const : "percentage" as const,
                value: Number(o.discountValue) || 0,
                amount: Number(o.discountAmount || o.discount) || 0,
                serverTotal: Number(o.total),
                serverGross: Number(o.gross),
              };
              setAppliedDiscount({
                id: discObj.id,
                name: discObj.name,
                discountType: discObj.discountType,
                value: discObj.value,
                requiresApproval: false,
              });
              onDiscountApplied?.(discObj);
            }
          } catch (e) {
            // Ignore
          }
        }
      } catch (err) {
        console.error("Error checking order discount request:", err);
      }
    };

    checkOrderDiscount();

    return () => {
      isMounted = false;
    };
  }, [open, orderId, canApproveOrReject, onDiscountApplied]);

  // Real-time socket listener for instant approval/rejection updates
  useEffect(() => {
    if (!open) return;

    const unsubscribe = subscribeDiscountEvents((eventName, payload) => {
      if (!payload) return;
      const item = payload.request || payload.data || payload;
      const targetId = item?._id || item?.id;
      const targetOrderId =
        typeof item?.orderId === "object"
          ? item.orderId?._id || item.orderId?.id || item.orderId?.orderId
          : item?.orderId;
      const status = item?.status;

      const isMatch =
        (targetId && (targetId === requestId || targetId === existingRequest?._id || targetId === existingRequest?.id)) ||
        (orderId && targetOrderId && String(targetOrderId) === String(orderId));

      if (isMatch) {
        if (status === "approved") {
          playNotificationSound();
          setIsAwaitingApprovalOpen(false);
          const offerToApply = pendingApprovalOffer || {
            id: item?.discountId || item?.discount?._id || item?.discount?.id || "",
            name: item?.discountName || item?.discount?.name || "Discount",
            discountType:
              item?.discountType ||
              item?.discount?.discountType ||
              "percentage",
            value: item?.discountValue ?? item?.discount?.value ?? 0,
            requiresApproval: true,
          };
          setAppliedDiscount(offerToApply);
          setExistingRequest((prev) => (prev ? { ...prev, status: "approved" } : item));
          showSuccessToast(t("Discount request approved and applied"));

          const ordIdToFetch = targetOrderId || orderId;
          if (ordIdToFetch) {
            import("@/features/orders/api/ordersApi")
              .then(({ getOrderById }) => getOrderById(String(ordIdToFetch)))
              .then((res: any) => {
                const o = res?.order || res?.data?.order || res?.data || res;
                if (o) {
                  setServerDiscountOrder(o);
                  onDiscountApplied?.({
                    id: offerToApply.id,
                    name: offerToApply.name || o.discountReason?.replace(/^Cashier discount:\s*/i, "") || "Discount",
                    discountType: offerToApply.discountType,
                    value: Number(o.discountValue) || offerToApply.value || 0,
                    amount: Number(o.discountAmount || o.discount) || 0,
                    serverTotal: Number(o.total),
                    serverGross: Number(o.gross),
                  });
                }
              })
              .catch((e) => console.error("Error fetching order after approval:", e));
          }
        } else if (status === "rejected" || status === "cancelled") {
          setIsAwaitingApprovalOpen(false);
          setAppliedDiscount(null);
          setServerDiscountOrder(null);
          onDiscountApplied?.(null);
          setExistingRequest((prev) => (prev ? { ...prev, status: "rejected" } : item));
          showErrorToast(t("Discount request was rejected or cancelled"));
        }
      }
    });

    return () => {
      unsubscribe();
    };
  }, [open, requestId, existingRequest, orderId, pendingApprovalOffer, t, onDiscountApplied]);

  const orderGross = serverDiscountOrder
    ? Number(
        serverDiscountOrder.gross ??
        (serverDiscountOrder.subtotal != null && serverDiscountOrder.tax != null
          ? Number(serverDiscountOrder.subtotal) + Number(serverDiscountOrder.tax)
          : null) ??
        serverDiscountOrder.subtotal ??
        total
      )
    : total;

  const discountAmount = serverDiscountOrder
    ? Number(
        serverDiscountOrder.discountAmount ??
        serverDiscountOrder.discount ??
        (appliedDiscount ? (orderGross * appliedDiscount.value) / 100 : 0)
      )
    : appliedDiscount
      ? (total * appliedDiscount.value) / 100
      : 0;

  const finalTotal = serverDiscountOrder
    ? Number(serverDiscountOrder.total ?? Math.max(0, orderGross - discountAmount))
    : Math.max(0, total - discountAmount);

  // A pending discount request blocks payment for every order type — the
  // backend's PATCH /orders/:id/pay rejects it too (409), but disabling the
  // button here gives the cashier an immediate, clear reason instead of a
  // failed request after they've already picked a payment method.
  const hasUnresolvedDiscountRequest =
    !appliedDiscount && existingRequest?.status === "pending";

  const getOrFetchOrderId = async (): Promise<string | null> => {
    if (orderId) return orderId;
    if (onEnsureOrderId) {
      const newId = await onEnsureOrderId();
      return newId;
    }
    return null;
  };

  // Previously branched on the CURRENT user's own role (canApproveOrReject)
  // to decide whether to show a local "Approval Request" confirm dialog
  // (admin/manager/superadmin) or send a real apply request and wait
  // (cashier/staff) — regardless of what the offer or backend actually
  // required. That meant an admin/manager picking a "Requires approval"
  // offer saw a confusing self-addressed "Approval Request from <their own
  // name>" screen before the backend was ever even called, and — since
  // only a literal super-admin role is auto-approved server-side
  // (cashierDiscountController.applyDiscount) — an admin/manager's own
  // click-through there could still come back "pending" underneath, with
  // no real DiscountRequest for another manager to actually see/approve
  // until they happened to click through this local dialog too.
  // The backend is the only source of truth for whether a specific
  // discount, for this specific requester, actually needs approval — so
  // always call applyCashierDiscount and branch purely on its response.
  const handleSelectOffer = async (offer: DiscountOfferItem) => {
    setIsSelectOfferOpen(false);
    setIsDiscountApiLoading(true);
    try {
      const targetOrderId = await getOrFetchOrderId();
      if (!targetOrderId) {
        showErrorToast(t("Order ID is required to apply discount"));
        return;
      }
      const res = await cashierDiscountsApi.applyCashierDiscount(offer.id, targetOrderId);

      if (res?.status === "pending") {
        setPendingApprovalOffer(offer);
        const reqId = res?.request?._id || res?.request?.id || null;
        setRequestId(reqId);
        setIsAwaitingApprovalOpen(true);

        // Broadcast socket, in-tab, and cross-tab event so pending requests panel & manager dashboard update immediately
        const reqItem =
          res?.request || {
            _id: reqId,
            id: reqId,
            status: "pending",
            discountId: offer.id,
            discountName: offer.name,
            discountValue: offer.value,
          };
        const payload = {
          request: reqItem,
          data: reqItem,
          status: "pending",
          _id: reqId,
          id: reqId,
          orderId: targetOrderId,
        };
        broadcastDiscountEvent("discount_request_created", payload);
        broadcastDiscountEvent("cashier_discount_request", payload);
        broadcastDiscountEvent("discount_request_updated", payload);
      } else {
        const orderData = res?.order || (res as any)?.data?.order || (res as any)?.data;
        if (orderData) {
          setServerDiscountOrder(orderData);
        }
        setAppliedDiscount(offer);
        onDiscountApplied?.({
          id: offer.id,
          name: offer.name || orderData?.discountReason?.replace(/^Cashier discount:\s*/i, "") || "Discount",
          discountType: offer.discountType,
          value: Number(orderData?.discountValue) || offer.value || 0,
          amount:
            Number(orderData?.discountAmount || orderData?.discount) ||
            (offer.discountType === "fixed"
              ? Math.min(orderGross, offer.value)
              : (orderGross * offer.value) / 100),
          serverTotal: Number(orderData?.total),
          serverGross: Number(orderData?.gross),
        });
        showSuccessToast(t("Discount applied successfully"));
      }
    } catch (err: any) {
      console.error("Error applying discount preset:", err);
      showErrorToast(err?.response?.data?.message || t("Failed to apply discount"));
    } finally {
      setIsDiscountApiLoading(false);
    }
  };

  const handleApproveRequest = async (offer: DiscountOfferItem) => {
    setIsDiscountApiLoading(true);
    try {
      const targetOrderId = await getOrFetchOrderId();
      if (targetOrderId) {
        if (requestId) {
          const appRes = await cashierDiscountsApi.approveDiscountRequest(requestId);
          const o = appRes?.order || appRes?.data?.order || appRes?.data;
          if (o && (Number(o.discountAmount) > 0 || Number(o.discount) > 0 || Number(o.total) > 0)) {
            setServerDiscountOrder(o);
            onDiscountApplied?.({
              id: offer.id,
              name: offer.name || o.discountReason?.replace(/^Cashier discount:\s*/i, "") || "Discount",
              discountType: offer.discountType,
              value: Number(o.discountValue) || offer.value || 0,
              amount: Number(o.discountAmount || o.discount) || 0,
              serverTotal: Number(o.total),
              serverGross: Number(o.gross),
            });
          } else {
            try {
              const { getOrderById } = await import("@/features/orders/api/ordersApi");
              const orderData: any = await getOrderById(String(targetOrderId));
              const fetched = orderData?.order || orderData?.data?.order || orderData?.data || orderData;
              if (fetched) {
                setServerDiscountOrder(fetched);
                onDiscountApplied?.({
                  id: offer.id,
                  name: offer.name || fetched.discountReason?.replace(/^Cashier discount:\s*/i, "") || "Discount",
                  discountType: offer.discountType,
                  value: Number(fetched.discountValue) || offer.value || 0,
                  amount: Number(fetched.discountAmount || fetched.discount) || 0,
                  serverTotal: Number(fetched.total),
                  serverGross: Number(fetched.gross),
                });
              }
            } catch (e) {
              console.error("Error fetching order after approve:", e);
            }
          }
          broadcastDiscountEvent("discount_request_approved", {
            request: { _id: requestId, id: requestId, status: "approved" },
            status: "approved",
            id: requestId,
            orderId: targetOrderId,
          });
        } else {
          const res = await cashierDiscountsApi.applyCashierDiscount(offer.id, targetOrderId);
          const o = res?.order || (res as any)?.data?.order || (res as any)?.data;
          if (o) {
            setServerDiscountOrder(o);
            onDiscountApplied?.({
              id: offer.id,
              name: offer.name || o.discountReason?.replace(/^Cashier discount:\s*/i, "") || "Discount",
              discountType: offer.discountType,
              value: Number(o.discountValue) || offer.value || 0,
              amount: Number(o.discountAmount || o.discount) || 0,
              serverTotal: Number(o.total),
              serverGross: Number(o.gross),
            });
          }
        }
      }
      setAppliedDiscount(offer);
      showSuccessToast(t("Discount request approved and applied"));
    } catch (err: any) {
      console.error("Error approving discount request:", err);
      setAppliedDiscount(offer);
      showSuccessToast(t("Discount request approved and applied"));
    } finally {
      setIsDiscountApiLoading(false);
      setIsApprovalRequestOpen(false);
      setPendingApprovalOffer(null);
      setRequestId(null);
    }
  };

  const handleRejectRequest = async () => {
    if (requestId) {
      try {
        await cashierDiscountsApi.rejectDiscountRequest(requestId);
        broadcastDiscountEvent("discount_request_rejected", {
          request: { _id: requestId, id: requestId, status: "rejected" },
          status: "rejected",
          id: requestId,
        });
      } catch (err: any) {
        console.error("Error rejecting discount request:", err);
      }
    }
    setIsApprovalRequestOpen(false);
    setPendingApprovalOffer(null);
    setRequestId(null);
    showErrorToast(t("Approval request rejected"));
  };

  const handleCancelAwaitingRequest = async () => {
    if (requestId) {
      try {
        setIsDiscountApiLoading(true);
        await cashierDiscountsApi.cancelDiscountRequest(requestId);
        broadcastDiscountEvent("discount_request_cancelled", {
          request: { _id: requestId, id: requestId, status: "cancelled" },
          status: "cancelled",
          id: requestId,
        });
      } catch (err: any) {
        console.error("Error cancelling discount request:", err);
      } finally {
        setIsDiscountApiLoading(false);
      }
    }
    setIsAwaitingApprovalOpen(false);
    setPendingApprovalOffer(null);
    setAppliedDiscount(null);
    setServerDiscountOrder(null);
    setExistingRequest(null);
    setRequestId(null);
    onDiscountApplied?.(null);
    showErrorToast(t("Discount request cancelled"));
  };

  const handleConfirmPayment = () => {
    onConfirm(
      method,
      appliedDiscount
        ? {
          id: appliedDiscount.id,
          name: appliedDiscount.name,
          discountType: appliedDiscount.discountType,
          value: serverDiscountOrder?.discountValue ?? appliedDiscount.value,
          discountAmount,
        }
        : undefined
    );
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          showCloseButton={false}
          className="w-[696px] max-w-[calc(100%-2rem)] gap-6 rounded-[12px] border border-[#CACBD4] bg-white p-6 shadow-xl sm:max-w-[696px]"
        >
          <DialogHeader className="p-0">
            <DialogTitle className="text-[24px] font-semibold tracking-[0.48px] text-black">
              {t("Choose Payment method")}
            </DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-6">
            {/* 1. Applied Discount Summary Banner (Approved) */}
            {appliedDiscount && (
              <div className="w-full rounded-[16px] border-dashed-separator bg-[#FAFAF7] px-3 py-4 flex flex-col gap-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-[12px] font-bold text-[#059B5A] bg-[#E2F4ED] border border-[#059B5A] px-2.5 py-1 rounded-full">
                    <CheckCircle2 className="size-3.5" />
                    <span>{t("Discount Approved & Applied")}</span>
                  </div>
                </div>
                <div className="flex flex-col gap-[18px] w-full">
                  <div className="flex items-center justify-between text-[16px] text-[#23252A]">
                    <span className="font-normal">{t("Subtotal:")}</span>
                    <div className="flex items-center gap-1">
                      <span className="font-medium">{t("EGP")}</span>
                      <span className="font-semibold">{orderGross.toFixed(2)}</span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[16px] text-[#23252A]">
                    <span className="font-normal">
                      {t("Discount ( ")}
                      <span className="font-bold">
                        {formatOfferValue(
                          Number(
                            serverDiscountOrder?.discountValue ??
                              appliedDiscount.value,
                          ),
                          serverDiscountOrder?.discountType === "fixed"
                            ? "fixed"
                            : appliedDiscount.discountType,
                        )}{" "}
                      </span>
                      <span className="font-bold">
                        {appliedDiscount.name ||
                          serverDiscountOrder?.discountReason?.replace(/^Cashier discount:\s*/i, "")}
                      </span>
                      {t("):")}
                    </span>
                    <div className="flex items-center gap-1">
                      <span className="font-medium">{t("EGP")}</span>
                      <span className="font-semibold">{discountAmount.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
                <div className="h-[50px] w-full px-3 bg-[#F8F8F8] rounded-[12px] border border-[#8F6900] flex items-center justify-between">
                  <div className="flex items-center text-[16px] text-black">
                    <span className="font-semibold">
                      {formatOfferValue(
                        Number(
                          serverDiscountOrder?.discountValue ??
                            appliedDiscount.value,
                        ),
                        serverDiscountOrder?.discountType === "fixed"
                          ? "fixed"
                          : appliedDiscount.discountType,
                      )}
                    </span>
                    <span className="font-normal">
                      &nbsp;-{" "}
                      {appliedDiscount.name ||
                        serverDiscountOrder?.discountReason?.replace(/^Cashier discount:\s*/i, "")}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedDiscount(null);
                      setServerDiscountOrder(null);
                      setExistingRequest(null);
                      onDiscountApplied?.(null);
                    }}
                    className="text-[16px] font-semibold text-[#C90000] hover:underline cursor-pointer"
                  >
                    {t("Remove Offer")}
                  </button>
                </div>
              </div>
            )}

            {/* 2. Still Pending (Awaiting Approval) Banner */}
            {!appliedDiscount && existingRequest && existingRequest.status === "pending" && (
              <div className="w-full rounded-[14px] bg-[#FFF9E6] border border-[#8F6900] p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Clock className="size-4.5 text-[#8F6900] shrink-0" />
                    <span className="text-[14px] font-bold text-[#8F6900]">
                      {t("Discount Request Awaiting Approval")}
                    </span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#8F6900] text-white">
                    {t("Pending")}
                  </span>
                </div>
                <div className="text-[13px] text-[#333333]">
                  <span className="font-bold">
                    {formatOfferValue(
                      existingRequest.discountValue ??
                        existingRequest.discount?.value ??
                        0,
                      existingRequest.discountType ||
                        existingRequest.discount?.discountType ||
                        "percentage",
                    )}{" "}
                    {t("Discount")}
                  </span>
                  {" — "}
                  <span className="font-medium">{existingRequest.discountName || existingRequest.discount?.name || "Discount"}</span>
                </div>
                <p className="text-[12px] text-[#666666] leading-relaxed">
                  {t("This order has a discount request awaiting manager approval. Payment is disabled until the manager approves, rejects, or you cancel the request.")}
                </p>
                <div className="flex items-center justify-between pt-1 border-t border-[#8F6900]/20">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsAwaitingApprovalOpen(true)}
                    className="group h-[36px] px-3 rounded-[6px] border border-[#8F6900] bg-white text-[12px] font-semibold text-[#8F6900] hover:bg-[#F5F0EA] active:scale-[0.98] transition-all duration-150 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Clock className="size-3.5 transition-transform duration-200 group-hover:scale-110" />
                    <span>{t("Wait / View Request")}</span>
                  </Button>
                </div>
              </div>
            )}

            {/* 3. Rejected Banner */}
            {!appliedDiscount && existingRequest && existingRequest.status === "rejected" && (
              <div className="w-full rounded-[14px] bg-[#FDE8E8] border border-[#C90000] p-4 flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <AlertCircle className="size-4.5 text-[#C90000] shrink-0" />
                  <span className="text-[14px] font-bold text-[#C90000]">
                    {t("Discount Request Rejected")}
                  </span>
                </div>
                <p className="text-[12px] text-[#595959] leading-relaxed">
                  {t("The manager rejected the discount request for this order. You can proceed with the order at regular price.")}
                </p>
              </div>
            )}

            {/* Payment Method Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6">
              {paymentOptions.map((option) => {
                const Icon = option.icon;
                const isActive = option.method === method;

                return (
                  <button
                    key={option.method}
                    type="button"
                    className={cn(
                      "group/opt flex flex-1 flex-col items-center justify-center gap-2 rounded-[5px] px-4 py-8 transition-all duration-200 cursor-pointer select-none active:scale-95 hover:border-[#8F6900]/50",
                      isActive
                        ? "border-2 border-[#8F6900] bg-[#F5F0EA] shadow-xs"
                        : "border-2 border-[#E5E5E5] bg-[#FAFAF7]",
                    )}
                    onClick={() => setMethod(option.method)}
                  >
                    <Icon className="size-6 text-black transition-transform duration-200 group-hover/opt:scale-110" />
                    <span
                      className={cn(
                        "text-[18px] leading-[19.26px] tracking-[0.36px] text-black",
                        isActive ? "font-bold" : "font-medium",
                      )}
                    >
                      {t(option.label)}
                    </span>
                  </button>
                );
              })}
            </div>

            {method === "mix" && (
              <div className="rounded-[16px] border border-[#CACBD4] bg-[#FAFAF7] p-6">
                <div className="grid grid-cols-2 gap-[24px]">
                  <label className="flex flex-col gap-[10px]">
                    <span className={fieldLabel}>
                      {t("Cash Amount")} <span className="text-[#D40000]">*</span>
                    </span>
                    <Input
                      value={cashAmount}
                      onChange={(event) => setCashAmount(event.target.value)}
                      placeholder="0.00"
                      className={fieldInput}
                    />
                  </label>
                  <label className="flex flex-col gap-[10px]">
                    <span className={fieldLabel}>
                      {t("Visa Amount")} <span className="text-[#D40000]">*</span>
                    </span>
                    <Input
                      value={cardAmount}
                      onChange={(event) => setCardAmount(event.target.value)}
                      placeholder="0.00"
                      className={fieldInput}
                    />
                  </label>
                </div>
              </div>
            )}

            {(method === "card" || method === "instapay" || method === "mix") && (
              <label className="flex flex-col gap-[10px]">
                <span className={fieldLabel}>
                  {t("Transaction reference number")}{" "}
                  <span className="text-[13px] font-medium text-[#595959]">
                    ({t("Optional")})
                  </span>
                </span>
                <Input
                  value={transactionRef}
                  onChange={(event) => setTransactionRef(event.target.value)}
                  placeholder="e.g. TXN-123456"
                  className={fieldInput}
                />
              </label>
            )}
          </div>

          {/* Separator Line & Action Buttons */}
          <div className="w-full border-t border-[#CACBD4] pt-4 flex flex-col gap-4">
            {/* Apply Discount Button (Code 1 & Code 5) */}
            <div className="w-full">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsSelectOfferOpen(true)}
                className="group h-[56px] w-full rounded-[5px] border border-[#8F6900] bg-white text-[16px] font-semibold text-[#8F6900] hover:bg-[#F5F0EA] active:scale-[0.99] transition-all duration-150 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Tag className="size-4.5 text-[#8F6900] transition-transform duration-200 group-hover:scale-110" />
                <span>{t("Apply Discount")}</span>
              </Button>
            </div>

            <div className="flex items-center justify-end gap-4">
              <Button
                type="button"
                variant="outline"
                className="h-[56px] flex-1 px-[30px] py-4 rounded-[5px] border border-[#8F6900] bg-white text-[16px] font-semibold text-[#8F6900] active:scale-[0.98] cursor-pointer"
                onClick={() => onOpenChange(false)}
              >
                {t("Cancel")}
              </Button>
              <Button
                type="button"
                className="h-[56px] flex-1 px-[30px] py-4 rounded-[5px] bg-[#8F6900] text-[16px] font-semibold text-white active:scale-[0.98] cursor-pointer disabled:opacity-60"
                disabled={isLoading || hasUnresolvedDiscountRequest}
                onClick={handleConfirmPayment}
              >
                <span>
                  {t("Confirm Payment")}{" "}
                  <span className="font-bold">EGP {finalTotal.toFixed(2)}</span>
                </span>
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Select Discount Offer Dialog (Code 2 & 3) */}
      <SelectDiscountOfferDialog
        open={isSelectOfferOpen}
        onOpenChange={setIsSelectOfferOpen}
        onSelectOffer={handleSelectOffer}
      />

      {/* Approval Request Dialog (Flow 1: Super Admin / Admin / Manager) */}
      <DiscountApprovalRequestDialog
        open={isApprovalRequestOpen}
        offer={pendingApprovalOffer}
        isLoading={isDiscountApiLoading}
        onOpenChange={setIsApprovalRequestOpen}
        onApprove={handleApproveRequest}
        onReject={handleRejectRequest}
      />

      {/* Awaiting Manager Approval Dialog (Flow 2: Other Roles) */}
      <AwaitingManagerApprovalDialog
        open={isAwaitingApprovalOpen}
        offer={pendingApprovalOffer}
        isLoading={isDiscountApiLoading}
        onOpenChange={(open) => {
          setIsAwaitingApprovalOpen(open);
          if (!open) {
            // Cashier closed the dialog to see another order
            onOpenChange(false);
          }
        }}
        onCancelRequest={handleCancelAwaitingRequest}
      />
    </>
  );
};

export default PaymentDialog;

