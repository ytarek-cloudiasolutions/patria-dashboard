import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, ShoppingCart } from "lucide-react";
import { useTranslation } from "@/shared/i18n/useTranslation";
import HeaderLayout from "@/layouts/HeaderLayout";
import DefaultButton from "@/shared/components/DefaultButton";
import SearchInputField from "@/shared/components/SearchInputField";
import DropdownSelect from "@/shared/components/DropdownSelect";
import PurchasingOverview from "./components/PurchasingOverview";
import PurchasingTable from "./components/PurchasingTable";
import CreatePoDialog from "./components/CreatePoDialog";
import PaymentDialog from "./components/PaymentDialog";
import DeleteDialog from "@/shared/components/DeleteDialog";
import {
  PURCHASING_STATUS_FILTERS,
} from "./data";
import type {
  PoFormState,
  PoStatus,
  ProductOption,
  PurchaseOrder,
  SupplierOption,
  WarehouseOption,
} from "./types";
import { usePurchasing } from "./hooks/usePurchasing";
import { useSuppliers } from "@/features/suppliers/hooks/useSuppliers";
import { useWarehouses } from "@/features/warehouses/hooks/useWarehouses";
import { useProducts } from "@/features/products/hooks/useProducts";
import {
  makePurchaseOrderPayment,
  receivePurchaseOrder,
  cancelPurchaseOrder,
  deletePurchaseOrder,
} from "./api/purchasingApi";
import { showSuccessToast, showErrorToast } from "@/shared/utils/toast";

const derivePoUiStatus = (o: any): PoStatus => {
  const rawStatus = String(o.status ?? "").toLowerCase();
  const paymentStatus = String(o.paymentStatus ?? "").toLowerCase();
  const totalAmount = Number(o.totalAmount ?? 0);
  const paidAmount = Number(o.paidAmount ?? o.paid ?? 0);

  if (rawStatus === "cancelled" || rawStatus === "canceled") {
    return "Canceled";
  }
  if (
    paymentStatus === "paid" ||
    (totalAmount > 0 && paidAmount >= totalAmount)
  ) {
    return "Paid";
  }
  if (
    rawStatus === "submitted" ||
    rawStatus === "received" ||
    paymentStatus === "partial" ||
    paidAmount > 0
  ) {
    return "Unpaid";
  }
  return "Pending";
};

const mapApiOrder = (o: any): PurchaseOrder => ({
  id: o._id ?? o.id,
  poNumber: o.poNumber ?? `PO-${(o._id ?? "").slice(-6).toUpperCase()}`,
  kind: "purchase order",
  // Backend model field is `supplierId`/`warehouseId` (populated in place
  // by .populate()), not `supplier`/`warehouse` — those keys never existed
  // in the response, so name/email always rendered blank for real orders.
  supplierId: o.supplierId?._id ?? o.supplierId ?? "",
  supplierName: o.supplierId?.name ?? o.supplierName ?? "",
  contactEmail: o.supplierId?.email ?? o.contactEmail ?? "",
  warehouseId: o.warehouseId?._id ?? o.warehouseId ?? "",
  warehouseName: o.warehouseId?.name ?? o.warehouseName ?? "",
  totalAmount: Number(o.totalAmount ?? 0),
  paid: Number(o.paidAmount ?? o.paid ?? 0),
  status: derivePoUiStatus(o),
  rawStatus: o.status,
  paymentStatus: o.paymentStatus,
  expectedDeliveryDate: o.expectedDeliveryDate ? new Date(o.expectedDeliveryDate).toLocaleDateString() : "",
  items: (o.items ?? []).map((i: any, idx: number) => ({
    id: i._id ?? i.id ?? `li-${idx}`,
    productId: i.productId?._id ?? i.productId ?? "",
    productName: i.productId?.name ?? i.productName ?? "",
    quantity: i.quantity ?? 0,
    unitCost: i.unitCost ?? i.unitPrice ?? 0,
    unit: i.unit ?? "kg",
  })),
});

const ProcurementPage = () => {
  const { t } = useTranslation();
  const { purchaseOrders: apiOrders, stats: apiStats, getPurchaseOrders, createPurchaseOrder, submitPurchaseOrder, loading: purchasingLoading } = usePurchasing();
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);

  // Real suppliers/warehouses/products for the Create PO dialog — it used
  // to source these from hardcoded mock ids (e.g. "bean", "arabica"), so
  // every submitted PO sent a fake, non-ObjectId id and the backend always
  // rejected it with "Supplier not found".
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { suppliers: apiSuppliers, getSuppliersList, loading: suppliersLoading } = useSuppliers() as any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { warehouses: apiWarehouses, getWarehouses, loading: warehousesLoading } = useWarehouses() as any;
  const { products: apiProducts, getProducts, isFetchingProducts } = useProducts();

  useEffect(() => { getPurchaseOrders(); }, [getPurchaseOrders]);
  useEffect(() => {
    if (apiOrders) {
      setOrders(
        apiOrders.filter(Boolean).map((o: any) => {
          const mapped = mapApiOrder(o);
          if (!mapped.supplierName && mapped.supplierId && apiSuppliers?.length) {
            const matchedSup = apiSuppliers.find(
              (s: any) => String(s._id ?? s.id) === String(mapped.supplierId),
            );
            if (matchedSup) {
              mapped.supplierName = matchedSup.name ?? "";
              mapped.contactEmail = mapped.contactEmail || matchedSup.email || "";
            }
          }
          if (!mapped.warehouseName && mapped.warehouseId && apiWarehouses?.length) {
            const matchedWh = apiWarehouses.find(
              (w: any) => String(w._id ?? w.id) === String(mapped.warehouseId),
            );
            if (matchedWh) {
              mapped.warehouseName = matchedWh.name ?? "";
            }
          }
          return mapped;
        }),
      );
    }
  }, [apiOrders, apiSuppliers, apiWarehouses]);
  useEffect(() => {
    getSuppliersList();
    getWarehouses();
    getProducts({ page: 1, limit: 200 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supplierOptions: SupplierOption[] = (apiSuppliers ?? []).map((s: any) => ({
    id: s._id ?? s.id,
    label: s.name,
    email: s.email ?? "",
  }));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const warehouseOptions: WarehouseOption[] = (apiWarehouses ?? []).map((w: any) => ({
    id: w._id ?? w.id,
    label: w.name,
  }));
  const productOptions: ProductOption[] = (apiProducts ?? []).map((p) => ({
    id: p.id,
    label: p.name,
    defaultCost: p.price ?? 0,
  }));
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [isStatusFilterOpen, setIsStatusFilterOpen] = useState(false);

  const [purchasingLoaded, setPurchasingLoaded] = useState(false);
  const [suppliersLoaded, setSuppliersLoaded] = useState(false);
  const [warehousesLoaded, setWarehousesLoaded] = useState(false);
  const [productsLoaded, setProductsLoaded] = useState(false);

  const purchasingStarted = useRef(purchasingLoading.fetch);
  const suppliersStarted = useRef(suppliersLoading.fetch);
  const warehousesStarted = useRef(warehousesLoading.fetch);
  const productsStarted = useRef(isFetchingProducts);

  useEffect(() => {
    if (purchasingLoading.fetch) {
      purchasingStarted.current = true;
    } else if (purchasingStarted.current) {
      setPurchasingLoaded(true);
    }
  }, [purchasingLoading.fetch]);

  useEffect(() => {
    if (suppliersLoading.fetch) {
      suppliersStarted.current = true;
    } else if (suppliersStarted.current) {
      setSuppliersLoaded(true);
    }
  }, [suppliersLoading.fetch]);

  useEffect(() => {
    if (warehousesLoading.fetch) {
      warehousesStarted.current = true;
    } else if (warehousesStarted.current) {
      setWarehousesLoaded(true);
    }
  }, [warehousesLoading.fetch]);

  useEffect(() => {
    if (isFetchingProducts) {
      productsStarted.current = true;
    } else if (productsStarted.current) {
      setProductsLoaded(true);
    }
  }, [isFetchingProducts]);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PurchaseOrder | null>(null);
  const [paymentTarget, setPaymentTarget] = useState<PurchaseOrder | null>(
    null,
  );

  const filteredOrders = useMemo(() => {
    const q = search.toLowerCase().trim();
    return orders.filter((order) => {
      if (
        statusFilter !== "all" &&
        order.status !== (statusFilter as PoStatus)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        order.poNumber.toLowerCase().includes(q) ||
        order.supplierName.toLowerCase().includes(q) ||
        order.contactEmail.toLowerCase().includes(q)
      );
    });
  }, [orders, search, statusFilter]);

  const overview = useMemo(() => {
    let total = 0;
    let pending = 0;
    let received = 0;
    let canceled = 0;
    for (const order of orders) {
      total += order.totalAmount;
      if (order.status === "Canceled" || order.rawStatus === "cancelled") {
        canceled++;
      } else if (order.rawStatus === "received" || order.status === "Paid") {
        received++;
      } else {
        pending++;
      }
    }
    return { total, pending, received, canceled };
  }, [orders]);

  const handleSavePo = (form: PoFormState) => {
    const items = form.items
      .filter((item) => item.productId && item.quantity > 0)
      .map((item) => ({
        productId: item.productId,
        productName:
          item.productName ||
          productOptions.find((p) => p.id === item.productId)?.label ||
          "",
        quantity: item.quantity,
        // Backend reads `item.unitCost` to compute each line's subtotal
        // (purchaseController.js createPurchaseOrder) — this was sending
        // `unitPrice`, a key the backend never reads, so every PO's
        // subtotal/totalAmount silently computed as 0 regardless of what
        // unit cost was entered.
        unitCost: item.unitCost ?? 0,
      }));
    createPurchaseOrder({
      supplierId: form.supplierId,
      warehouseId: form.warehouseId,
      expectedDeliveryDate: form.expectedDeliveryDate || undefined,
      items,
    });
  };

  const handleSubmitToSupplier = (order: PurchaseOrder) => {
    setOrders((prev) =>
      prev.map((o) =>
        String(o.id) === String(order.id)
          ? {
              ...o,
              rawStatus: "submitted",
              status: derivePoUiStatus({
                status: "submitted",
                paymentStatus: o.paymentStatus,
                totalAmount: o.totalAmount,
                paidAmount: o.paid,
              }),
            }
          : o,
      ),
    );
    submitPurchaseOrder(String(order.id));
  };

  const handleConfirmPayment = async (orderId: string | number, amount: number) => {
    try {
      // Was previously calling submitPurchaseOrder (POST /purchasing/:id/submit)
      // instead of the actual payment endpoint — the entered amount was
      // discarded and no payment was ever recorded against the PO.
      const res: any = await makePurchaseOrderPayment(String(orderId), amount);
      const updatedPo = res?.data?.purchaseOrder ?? res?.purchaseOrder ?? res?.data;
      setOrders((prev) =>
        prev.map((o) => {
          if (String(o.id) !== String(orderId)) return o;
          const nextPaid = Number(updatedPo?.paidAmount ?? o.paid + amount);
          const nextTotal = Number(updatedPo?.totalAmount ?? o.totalAmount);
          const nextPaymentStatus =
            updatedPo?.paymentStatus ??
            (nextPaid >= nextTotal ? "paid" : nextPaid > 0 ? "partial" : "unpaid");
          const nextUiStatus = derivePoUiStatus({
            status: o.rawStatus,
            paymentStatus: nextPaymentStatus,
            totalAmount: nextTotal,
            paidAmount: nextPaid,
          });
          return {
            ...o,
            paid: nextPaid,
            totalAmount: nextTotal,
            paymentStatus: nextPaymentStatus,
            status: nextUiStatus,
          };
        }),
      );
      showSuccessToast(res?.message || t("Payment recorded"));
      getPurchaseOrders();
    } catch (error: any) {
      showErrorToast(error?.response?.data?.message || t("Failed to record payment"));
    }
  };

  const handleMarkReceived = async (order: PurchaseOrder) => {
    try {
      const res: any = await receivePurchaseOrder(String(order.id));
      setOrders((prev) =>
        prev.map((o) =>
          String(o.id) === String(order.id)
            ? {
                ...o,
                rawStatus: "received",
                status: derivePoUiStatus({
                  status: "received",
                  paymentStatus: o.paymentStatus,
                  totalAmount: o.totalAmount,
                  paidAmount: o.paid,
                }),
              }
            : o,
        ),
      );
      showSuccessToast(res?.message || t("Purchase order marked as received"));
      getPurchaseOrders();
    } catch (error: any) {
      showErrorToast(error?.response?.data?.message || t("Failed to mark as received"));
    }
  };

  const handleCancelPo = async (order: PurchaseOrder) => {
    try {
      const res: any = await cancelPurchaseOrder(String(order.id));
      // Per backend contract: sets status="cancelled" and leaves paidAmount /
      // paymentStatus untouched so a cancelled order still shows its paid/remaining figures.
      setOrders((prev) =>
        prev.map((o) =>
          String(o.id) === String(order.id)
            ? {
                ...o,
                rawStatus: "cancelled",
                status: "Canceled",
              }
            : o,
        ),
      );
      showSuccessToast(res?.message || t("Purchase order canceled"));
      getPurchaseOrders();
    } catch (error: any) {
      showErrorToast(error?.response?.data?.message || t("Failed to cancel purchase order"));
    }
  };

  const handleConfirmDeletePo = async () => {
    if (!deleteTarget) return;
    const deletedId = String(deleteTarget.id);
    try {
      await deletePurchaseOrder(deletedId);
      setOrders((prev) => prev.filter((o) => String(o.id) !== deletedId));
      showSuccessToast(t("Purchase order deleted"));
      setDeleteTarget(null);
      getPurchaseOrders();
    } catch (error: any) {
      showErrorToast(error?.response?.data?.message || t("Failed to delete purchase order"));
    }
  };

  const isLoading = !purchasingLoaded || !suppliersLoaded || !warehousesLoaded || !productsLoaded;

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] w-full items-center justify-center animate-in fade-in-50 duration-300">
        <ShoppingCart className="size-16 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <section className="animate-in fade-in-50 duration-300">
      {isStatusFilterOpen && (
        <div className="pointer-events-none fixed inset-0 z-40 bg-black/40 transition-opacity animate-in fade-in-0 duration-200" />
      )}

      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <HeaderLayout
          title={t("Procurement & POs")}
          description={t("Supply chain management")}
        />
        <DefaultButton
          data={{
            buttonText: t("Create PO"),
            icon: <Plus className="size-4.5 transition-transform duration-200 group-hover:rotate-90" />,
            onClick: () => setIsCreateOpen(true),
            className: "transition-all duration-150 active:scale-[0.98]",
          }}
        />
      </div>

      <PurchasingOverview
        totalPurchases={apiStats.totalPurchases ?? overview.total}
        pendingRequests={apiStats.pendingCount ?? overview.pending}
        requestsReceived={apiStats.receivedCount ?? overview.received}
        canceled={apiStats.cancelledCount ?? overview.canceled}
      />

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex-1">
          <SearchInputField
            value={search}
            onChange={setSearch}
            placeholder={t("Search by PO number or supplier...")}
          />
        </div>
        <div className="sm:w-64">
          <DropdownSelect
            options={PURCHASING_STATUS_FILTERS.map((o) => ({ ...o, label: t(o.label) }))}
            selected={statusFilter}
            onSelect={setStatusFilter}
            onOpenChange={setIsStatusFilterOpen}
            placeholder={t("Status")}
            align="end"
            className="md:w-full"
            contentClassName="md:w-[var(--radix-dropdown-menu-trigger-width)]"
          />
        </div>
      </div>

      <PurchasingTable
        orders={filteredOrders}
        onSubmitToSupplier={handleSubmitToSupplier}
        onMakePayment={setPaymentTarget}
        onMarkReceived={handleMarkReceived}
        onCancel={handleCancelPo}
        onDelete={setDeleteTarget}
      />

      <CreatePoDialog
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
        onSave={handleSavePo}
        suppliers={supplierOptions}
        warehouses={warehouseOptions}
        products={productOptions}
      />

      <PaymentDialog
        open={!!paymentTarget}
        order={paymentTarget}
        onOpenChange={(open) => !open && setPaymentTarget(null)}
        onConfirm={handleConfirmPayment}
      />

      <DeleteDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
        data={{ item: deleteTarget?.poNumber ?? "", type: "purchase order" }}
        onConfirm={handleConfirmDeletePo}
      />
    </section>
  );
};

export default ProcurementPage;
