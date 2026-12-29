import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import CategoryTabs from "./components/CategoryTabs";
import EmployeeAccountsDialog from "./components/EmployeeAccountsDialog";
import OrderCart from "./components/OrderCart";
import PaymentDialog from "./components/PaymentDialog";
import PaymentRegistrationDialog from "./components/PaymentRegistrationDialog";
import PendingOrdersDialog from "./components/PendingOrdersDialog";
import PosShell from "./components/PosShell";
import PosSidebar from "./components/PosSidebar";
import PosTopbar from "./components/PosTopbar";
import { AvailabilityModal } from "@/features/dashboard/components/AvailabilityModal";
import ProductCustomizeDialog from "./components/ProductCustomizeDialog";
import ProductGrid from "./components/ProductGrid";
import ReceiptDialog from "./components/ReceiptDialog";
import PosGuidanceCard from "./components/PosGuidanceCard";
import SelectStaffDialog, {
  type StaffOrderConfirmationData,
} from "./components/SelectStaffDialog";
import ShiftSummaryDialog from "./components/ShiftSummaryDialog";
import OrderConfirmedDialog from "./components/OrderConfirmedDialog";
import AwaitingManagerApprovalDialog from "./components/AwaitingManagerApprovalDialog";
import type { DiscountOfferItem } from "./components/SelectDiscountOfferDialog";
import cashierDiscountsApi, {
  type DiscountApprovalRequestItem,
} from "@/features/offers/api/cashierDiscountsApi";
import {
  subscribeDiscountEvents,
  broadcastDiscountEvent,
} from "@/features/offers/utils/discountSocketBus";
import { playNotificationSound } from "@/shared/lib/notificationSound";
import { getSocket } from "@/shared/lib/socket";

import patriaLogo from "@/assets/images/svgs/patria-logo.svg";
import {
  EMPLOYEE_ACCOUNTS,
  nextLineId,
} from "./data";
import {
  type CartExtra,
  type CartItem,
  type EmployeeAccount,
  type OrderType,
  type PendingOrder,
  type PosCategory,
  type PosProduct,
  type PaymentMethod,
  extractCleanItemNotes,
} from "./types";
import { computeTotals, formatEgp, formatTime } from "./utils";
import OpenShiftDialog from "./components/OpenShiftDialog";
import CloseShiftDialog from "./components/CloseShiftDialog";
import { useProducts } from "@/features/products/hooks/useProducts";
import { useCategories } from "@/features/categories";
import { useOrders } from "@/features/orders/hooks/useOrders";
import { useTables } from "@/features/tables/hooks/useTables";
import { useShifts } from "@/features/shifts/hooks/useShifts";
import { showSuccessToast, showErrorToast } from "@/shared/utils/toast";
import { useTranslation } from "@/shared/i18n/useTranslation";
import { api } from "@/config/api";
import {
  getOrders,
  updateOrderItems,
} from "@/features/orders/api/ordersApi";
import {
  getRecipeItems,
  type RecipeItem,
} from "@/features/products/api/recipeApi";

type PosGuidanceStep = "shift" | "table" | "products";

type PosReceiptPricing = {
  subtotal?: number;
  extras?: number;
  tax?: number;
  discount?: number;
  total?: number;
};

const PosPage = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  // Backend data
  const { products, getProducts, loading: productsLoading } = useProducts();
  const { categories, getCategories } = useCategories();
  const { createNewOrder, isCreatingOrder, successMessage, errors } = useOrders();
  const { tables, getTables } = useTables();
  const {
    currentShift,
    loading: shiftsLoading,
    openShift: apiOpenShift,
    closeShift: apiCloseShift,
    getCurrentShift,
  } = useShifts();

  // Order context
  const [orderType, setOrderType] = useState<OrderType>("dine-in");
  const [selectedTable, setSelectedTable] = useState("");
  const [customerCount, setCustomerCount] = useState(0);
  const [customer, setCustomer] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [hasSearchedCustomer, setHasSearchedCustomer] = useState(false);
  const [notes, setNotes] = useState("");
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [sentToKitchen, setSentToKitchen] = useState(false);

  // Menu browsing
  const [activeCategory, setActiveCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [isProductsRequestPending, setProductsRequestPending] = useState(false);

  // Terminal chrome
  const [isOpenShiftDialogOpen, setIsOpenShiftDialogOpen] = useState(false);
  const [isCloseShiftDialogOpen, setIsCloseShiftDialogOpen] = useState(false);
  const [isTableMenuOpen, setTableMenuOpen] = useState(false);
  const [timeLabel, setTimeLabel] = useState(() => formatTime(new Date()));
  const [guidanceStep, setGuidanceStep] = useState<PosGuidanceStep | null>(null);

  // Active shift is driven by backend GET /pos/shifts/current response
  const isShiftActive = Boolean(currentShift && currentShift.status === "open");

  useEffect(() => {
    getProducts({
      limit: 100,
      context: "pos",
      productKind: "menu",
      fetchAllPages: true,
    });
    getCategories();
    getTables();
    getCurrentShift();
  }, [getProducts, getCategories, getTables, getCurrentShift]);

  const handleOpenShiftConfirm = (openingCash: number, notes: string) => {
    const trimmedNotes = notes.trim();
    apiOpenShift({
      openingBalance: openingCash,
      ...(trimmedNotes ? { notes: trimmedNotes } : {}),
    });
    setIsOpenShiftDialogOpen(false);
  };

  const [summaryShiftId, setSummaryShiftId] = useState<string | null>(null);

  const handleCloseShiftConfirm = (closingCash: number, notes: string) => {
    const shiftId = (currentShift as any)?._id || (currentShift as any)?.id || "";
    const trimmedNotes = notes.trim();
    if (shiftId) setSummaryShiftId(shiftId);
    apiCloseShift({
      shiftId,
      closingBalance: closingCash,
      ...(trimmedNotes ? { notes: trimmedNotes } : {}),
    });
    setIsCloseShiftDialogOpen(false);
    setShiftSummaryOpen(true);
  };

  // Dialogs
  const [customizeProduct, setCustomizeProduct] = useState<PosProduct | null>(null);
  const [editingLine, setEditingLine] = useState<CartItem | null>(null);
  const [isCustomizeOpen, setCustomizeOpen] = useState(false);
  /**
   * Recipe ingredients keyed by product id. The POS product payload doesn't
   * include recipes, so we look them up from `/recipes/{productId}` as soon
   * as a product is chosen and reuse the result for the rest of the session.
   */
  const recipeCacheRef = useRef<Record<string, RecipeItem[]>>({});
  const customizeRequestRef = useRef(0);
  const [isPaymentOpen, setPaymentOpen] = useState(false);
  const [isReceiptOpen, setReceiptOpen] = useState(false);
  const [isOrderConfirmedOpen, setOrderConfirmedOpen] = useState(false);
  const [orderConfirmedData, setOrderConfirmedData] = useState<{
    orderNumber: string;
    totalAmount: number;
    customerName: string;
    customerLabel?: string;
    customerPhone?: string;
    orderType: string;
    selectedTable: string;
    cartItems: CartItem[];
    paymentMethod: string;
    guestCount: number;
    mode?: "order" | "payment";
    notes?: string;
    subtotal?: number;
    extras?: number;
    tax?: number;
    discount?: number;
    discountName?: string;
  } | null>(null);
  const [isShiftSummaryOpen, setShiftSummaryOpen] = useState(false);
  const [isSelectStaffOpen, setSelectStaffOpen] = useState(false);
  const [isEmployeeAccountsOpen, setEmployeeAccountsOpen] = useState(false);
  const [isPaymentRegOpen, setPaymentRegOpen] = useState(false);
  const [payAccount, setPayAccount] = useState<EmployeeAccount | null>(null);
  const [employeeAccountsRefreshKey, setEmployeeAccountsRefreshKey] = useState(0);
  const [isPendingOpen, setPendingOpen] = useState(false);
  const [isAvailabilityOpen, setIsAvailabilityOpen] = useState(false);
  const [orderNumber, setOrderNumber] = useState("");
  const [pendingCreatePayload, setPendingCreatePayload] = useState<null | { method: PaymentMethod }>(null);
  const [loadedOrderId, setLoadedOrderId] = useState<string | null>(null);
  // Line IDs already confirmed on the backend order — used to detect newly
  // added items on a loaded pending order that still need to be sent to the kitchen.
  const [sentLineIds, setSentLineIds] = useState<Set<string>>(new Set());
  const [shiftOrders, setShiftOrders] = useState<Array<{ method: PaymentMethod; total: number }>>([]);
  const [appliedDiscountInfo, setAppliedDiscountInfo] = useState<{
    id?: string;
    name: string;
    discountType?: "percentage" | "fixed";
    value: number;
    amount: number;
    serverTotal?: number;
    serverGross?: number;
  } | null>(null);
  const wasCreatingRef = useRef(false);
  const pendingPaymentRef = useRef<{ method: PaymentMethod; total: number } | null>(null);

  // Pending discount request awaiting approval for currently loaded order
  const [isAwaitingApprovalOpen, setIsAwaitingApprovalOpen] = useState(false);
  const [pendingDiscountRequest, setPendingDiscountRequest] =
    useState<DiscountApprovalRequestItem | null>(null);
  const [isCancellingDiscount, setIsCancellingDiscount] = useState(false);

  const pendingDiscountOffer: DiscountOfferItem | null = useMemo(() => {
    if (!pendingDiscountRequest) return null;
    return {
      id:
        pendingDiscountRequest.discountId ||
        pendingDiscountRequest.discount?._id ||
        pendingDiscountRequest.discount?.id ||
        "",
      name:
        pendingDiscountRequest.discountName ||
        pendingDiscountRequest.discount?.name ||
        "Discount",
      discountType:
        pendingDiscountRequest.discountType ||
        pendingDiscountRequest.discount?.discountType ||
        "percentage",
      value:
        pendingDiscountRequest.discountValue ??
        pendingDiscountRequest.discount?.value ??
        0,
      requiresApproval: true,
    };
  }, [pendingDiscountRequest]);

  // Check cashier's discount requests (GET /cashier-discounts/requests/mine) for real-time status updates
  const syncDiscountStatus = useCallback(async () => {
    try {
      const requests = await cashierDiscountsApi.getMyDiscountRequests();
      if (!Array.isArray(requests)) return;

      const targetReqId =
        pendingDiscountRequest?._id || pendingDiscountRequest?.id;

      const match = requests.find((r) => {
        const reqId = r._id || r.id;
        if (targetReqId && reqId === targetReqId) return true;

        if (loadedOrderId) {
          const raw = r.orderId;
          if (typeof raw === "string") {
            return String(raw).toLowerCase() === String(loadedOrderId).toLowerCase();
          }
          if (typeof raw === "object" && raw) {
            const candidateIds = [raw._id, raw.id, raw.orderId]
              .filter(Boolean)
              .map((x) => String(x).toLowerCase());
            return candidateIds.includes(String(loadedOrderId).toLowerCase());
          }
        }

        if (isAwaitingApprovalOpen && (r.status === "approved" || r.status === "rejected")) {
          return true;
        }

        return false;
      });

      if (!match) return;

      if (match.status === "approved") {
        playNotificationSound();
        showSuccessToast(t("Discount approved by manager!"));
        setIsAwaitingApprovalOpen(false);
        setPendingDiscountRequest(null);
      } else if (match.status === "rejected") {
        showErrorToast(t("Discount request was rejected"));
        setIsAwaitingApprovalOpen(false);
        setPendingDiscountRequest(null);
      } else if (match.status === "pending") {
        setPendingDiscountRequest(match);
      }
    } catch (err) {
      console.error("Failed to sync discount status:", err);
    }
  }, [
    pendingDiscountRequest,
    loadedOrderId,
    isAwaitingApprovalOpen,
    t,
  ]);

  // 300ms debounced tables refresh
  const tablesDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const debouncedFetchTables = useCallback(() => {
    if (tablesDebounceRef.current) clearTimeout(tablesDebounceRef.current);
    tablesDebounceRef.current = setTimeout(() => {
      getTables();
    }, 300);
  }, [getTables]);

  // 300ms debounced products refresh honoring active search & category filters
  const productsDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const debouncedFetchProducts = useCallback(() => {
    if (productsDebounceRef.current) clearTimeout(productsDebounceRef.current);
    setProductsRequestPending(true);
    productsDebounceRef.current = setTimeout(() => {
      const params: Record<string, any> = {
        limit: 100,
        context: "pos",
        productKind: "menu",
        fetchAllPages: true,
      };
      if (search.trim()) {
        params.search = search.trim();
      }
      if (activeCategory !== "all") {
        const selectedCategoryObj = categories.find(
          (c) => (c.name || "").toLowerCase().replace(/\s+/g, "-") === activeCategory
        );
        if (selectedCategoryObj) {
          params.category = selectedCategoryObj.id || selectedCategoryObj.name;
        } else {
          params.category = activeCategory;
        }
      }
      getProducts(params);
    }, 300);
  }, [search, activeCategory, categories, getProducts]);

  useEffect(() => {
    if (!productsLoading.fetch) setProductsRequestPending(false);
  }, [productsLoading.fetch]);

  // 300ms debounced categories refresh
  const categoriesDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const debouncedFetchCategories = useCallback(() => {
    if (categoriesDebounceRef.current) clearTimeout(categoriesDebounceRef.current);
    categoriesDebounceRef.current = setTimeout(() => {
      getCategories();
    }, 300);
  }, [getCategories]);

  // 300ms debounced shifts refresh
  const shiftsDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const debouncedFetchShift = useCallback(() => {
    if (shiftsDebounceRef.current) clearTimeout(shiftsDebounceRef.current);
    shiftsDebounceRef.current = setTimeout(() => {
      getCurrentShift();
    }, 300);
  }, [getCurrentShift]);

  // 300ms debounced discount sync
  const discountDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const debouncedSyncDiscount = useCallback(() => {
    if (discountDebounceRef.current) clearTimeout(discountDebounceRef.current);
    discountDebounceRef.current = setTimeout(() => {
      syncDiscountStatus();
    }, 300);
  }, [syncDiscountStatus]);

  // Listen for real-time POS data events via Socket.IO & BroadcastChannel (300ms debounced)
  useEffect(() => {
    const socket = getSocket();

    // 1. Bus subscription (all socket events + broadcast events)
    const unsubscribeDiscounts = subscribeDiscountEvents(() => {
      debouncedSyncDiscount();
    });

    // 2. Event handlers
    const handleTableUpdate = () => {
      debouncedFetchTables();
    };

    const handleProductUpdate = () => {
      debouncedFetchProducts();
    };

    const handleCategoryUpdate = () => {
      debouncedFetchCategories();
      debouncedFetchProducts();
    };

    const handleShiftUpdate = () => {
      debouncedFetchShift();
    };

    const handleDiscountUpdate = () => {
      debouncedSyncDiscount();
    };

    const handleConnect = () => {
      debouncedFetchTables();
      debouncedFetchProducts();
      debouncedFetchCategories();
      debouncedFetchShift();
      debouncedSyncDiscount();
    };

    socket.on("connect", handleConnect);

    // Tables & Orders (order updates/creation affect table occupancy/status)
    socket.on("tableUpdated", handleTableUpdate);
    socket.on("tableCreated", handleTableUpdate);
    socket.on("tableDeleted", handleTableUpdate);
    socket.on("tableStatusUpdated", handleTableUpdate);
    socket.on("reservationUpdated", handleTableUpdate);
    socket.on("reservationCreated", handleTableUpdate);
    socket.on("reservationDeleted", handleTableUpdate);
    socket.on("newOrder", handleTableUpdate);
    socket.on("orderUpdated", handleTableUpdate);
    socket.on("orderPaid", handleTableUpdate);
    socket.on("orderCancelled", handleTableUpdate);

    // Products & Inventory / 86 availability
    socket.on("productUpdated", handleProductUpdate);
    socket.on("productCreated", handleProductUpdate);
    socket.on("productDeleted", handleProductUpdate);
    socket.on("inventoryUpdated", handleProductUpdate);
    socket.on("stockUpdated", handleProductUpdate);
    socket.on("availabilityUpdated", handleProductUpdate);

    // Categories
    socket.on("categoryUpdated", handleCategoryUpdate);
    socket.on("categoryCreated", handleCategoryUpdate);
    socket.on("categoryDeleted", handleCategoryUpdate);

    // Shifts
    socket.on("shiftStarted", handleShiftUpdate);
    socket.on("shiftEnded", handleShiftUpdate);
    socket.on("shiftClosed", handleShiftUpdate);
    socket.on("shiftOpened", handleShiftUpdate);
    socket.on("shiftUpdated", handleShiftUpdate);

    // Discounts
    socket.on("discount_request_updated", handleDiscountUpdate);
    socket.on("discount_request_approved", handleDiscountUpdate);
    socket.on("discount_request_rejected", handleDiscountUpdate);
    socket.on("discount_request_created", handleDiscountUpdate);
    socket.on("discount_request_cancelled", handleDiscountUpdate);
    socket.on("orderDiscountUpdated", handleDiscountUpdate);

    return () => {
      unsubscribeDiscounts();
      if (tablesDebounceRef.current) clearTimeout(tablesDebounceRef.current);
      if (productsDebounceRef.current) clearTimeout(productsDebounceRef.current);
      if (categoriesDebounceRef.current) clearTimeout(categoriesDebounceRef.current);
      if (shiftsDebounceRef.current) clearTimeout(shiftsDebounceRef.current);
      if (discountDebounceRef.current) clearTimeout(discountDebounceRef.current);

      socket.off("connect", handleConnect);
      socket.off("tableUpdated", handleTableUpdate);
      socket.off("tableCreated", handleTableUpdate);
      socket.off("tableDeleted", handleTableUpdate);
      socket.off("tableStatusUpdated", handleTableUpdate);
      socket.off("reservationUpdated", handleTableUpdate);
      socket.off("reservationCreated", handleTableUpdate);
      socket.off("reservationDeleted", handleTableUpdate);
      socket.off("newOrder", handleTableUpdate);
      socket.off("orderUpdated", handleTableUpdate);
      socket.off("orderPaid", handleTableUpdate);
      socket.off("orderCancelled", handleTableUpdate);
      socket.off("productUpdated", handleProductUpdate);
      socket.off("productCreated", handleProductUpdate);
      socket.off("productDeleted", handleProductUpdate);
      socket.off("inventoryUpdated", handleProductUpdate);
      socket.off("stockUpdated", handleProductUpdate);
      socket.off("availabilityUpdated", handleProductUpdate);
      socket.off("categoryUpdated", handleCategoryUpdate);
      socket.off("categoryCreated", handleCategoryUpdate);
      socket.off("categoryDeleted", handleCategoryUpdate);
      socket.off("shiftStarted", handleShiftUpdate);
      socket.off("shiftEnded", handleShiftUpdate);
      socket.off("shiftClosed", handleShiftUpdate);
      socket.off("shiftOpened", handleShiftUpdate);
      socket.off("shiftUpdated", handleShiftUpdate);
      socket.off("discount_request_updated", handleDiscountUpdate);
      socket.off("discount_request_approved", handleDiscountUpdate);
      socket.off("discount_request_rejected", handleDiscountUpdate);
      socket.off("discount_request_created", handleDiscountUpdate);
      socket.off("discount_request_cancelled", handleDiscountUpdate);
      socket.off("orderDiscountUpdated", handleDiscountUpdate);
    };
  }, [
    debouncedFetchTables,
    debouncedFetchProducts,
    debouncedFetchCategories,
    debouncedFetchShift,
    debouncedSyncDiscount,
  ]);

  // When awaiting approval dialog is open, do an initial sync on dialog open.
  // Real-time resolution is driven by WebSockets above, with an unobtrusive 30s safety net.
  useEffect(() => {
    if (!isAwaitingApprovalOpen) return;

    syncDiscountStatus();
    const interval = setInterval(syncDiscountStatus, 30000);

    return () => {
      clearInterval(interval);
    };
  }, [isAwaitingApprovalOpen, syncDiscountStatus]);

  // Dynamically map backend tables to POS dropdown options. No mock fallback —
  // a silent fallback to fake table numbers here previously masked a real bug
  // (staff-role users got 403 from GET /tables and never noticed, since the
  // dropdown kept showing plausible-looking fake tables instead of erroring).
  const tableOptions = useMemo(() => {
    if (!tables || tables.length === 0) return [];

    const available = tables
      .filter((t) => t.status === "available")
      .sort((a, b) => a.number - b.number);

    const busy = tables
      .filter((t) => t.status !== "available")
      .sort((a, b) => a.number - b.number);

    const options: any[] = [];

    if (available.length > 0) {
      options.push({ label: "Available", value: "hdr-available", isHeader: true });
      available.forEach((t) => {
        options.push({ value: `Table ${t.number}`, label: `Table ${t.number}` });
      });
    }

    if (busy.length > 0) {
      options.push({ label: "Busy", value: "hdr-busy", isHeader: true });
      busy.forEach((t) => {
        // Kept visible (so staff can see it's taken) but unselectable —
        // same pattern the Reservations table-picker already uses. This
        // list previously rendered every busy/occupied table as a normal
        // clickable option, so a cashier could still start a brand-new
        // dine-in order on a table someone was already sitting at.
        options.push({ value: `Table ${t.number}`, label: `Table ${t.number}`, disabled: true });
      });
    }

    if (options.length === 0) {
      return [...tables]
        .sort((a, b) => a.number - b.number)
        .map((t) => `Table ${t.number}`);
    }

    return options;
  }, [tables]);


  useEffect(() => {
    const timer = window.setInterval(
      () => setTimeLabel(formatTime(new Date())),
      1000,
    );
    return () => window.clearInterval(timer);
  }, []);

  // Detect when order creation finishes (loading true → false)
  useEffect(() => {
    if (wasCreatingRef.current && !isCreatingOrder) {
      wasCreatingRef.current = false;
      if (errors.create) {
        setPendingCreatePayload(null);
        // saga already shows error toast
      } else if (successMessage) {
        if (pendingPaymentRef.current) {
          setShiftOrders((prev) => [...prev, pendingPaymentRef.current!]);
          pendingPaymentRef.current = null;
        }
        setPendingCreatePayload(null);
        setPaymentOpen(false);
        finishWithReceipt();
      }
    }
    if (isCreatingOrder) {
      wasCreatingRef.current = true;
    }
  }, [isCreatingOrder, successMessage, errors.create]);

  // Fetch products whenever search or activeCategory changes
  useEffect(() => {
    debouncedFetchProducts();
    return () => {
      if (productsDebounceRef.current) clearTimeout(productsDebounceRef.current);
    };
  }, [debouncedFetchProducts]);

  // Map backend products → PosProduct (excluding non-sellable catalog entries)
  const posProducts: PosProduct[] = useMemo(() => {
    const inactiveCategoryNames = new Set(
      categories
        .filter((category) => category.active === false)
        .map((category) => (category.name || "").toLowerCase().trim()),
    );

    return products
      .filter((p) => {
        const productType = String(p.productType || "").toLowerCase();
        const categoryName = (p.category || "").toLowerCase().trim();
        const isNonSellableType =
          productType === "raw_material" || productType === "service";
        const isRawIngredientsCategory =
          categoryName === "raw ingredients" ||
          categoryName === "raw ingredient" ||
          categoryName === "ingredients" ||
          categoryName === "المكونات الخام";
        return (
          !isNonSellableType &&
          !isRawIngredientsCategory &&
          !inactiveCategoryNames.has(categoryName)
        );
      })
      .map((p) => ({
        id: p.id,
        name: p.name,
        price: p.price,
        originalPrice: (p as any).originalPrice,
        category: (p.category || "").toLowerCase().replace(/\s+/g, "-"),
        imageUrl: p.imageUrl,
        extras: p.extras?.map((e) => ({ id: e.id, name: e.name, price: e.price })) ?? [],
        variantGroups: p.variantGroups ?? [],
        recipe: p.recipe ?? [],
        // A 0-quantity product (not tracked as infinite stock) rendered
        // completely normally here — no badge, fully clickable — so staff
        // could keep ringing up something the kitchen had no stock for at
        // all. Only the "Low - N" badge existed; nothing ever covered the
        // actual sold-out case.
        stockBadge: p.isInfiniteStock
          ? undefined
          : (p.quantity ?? 0) <= 0
            ? "Sold Out"
            : (p.quantity ?? 0) < 10
              ? `Low - ${p.quantity}`
              : undefined,
        soldOut: !p.isInfiniteStock && (p.quantity ?? 0) <= 0,
      }));
  }, [categories, products]);

  // Map backend categories → PosCategory (excluding raw ingredients categories, prepend "All")
  const posCategories: PosCategory[] = useMemo(() => {
    const filteredCategories = categories.filter((c) => {
      const isIngr =
        (c as any).isIngredient ||
        (c.name || "").toLowerCase().trim() === "raw ingredients" ||
        (c.name || "").toLowerCase().trim() === "raw ingredient" ||
        (c.name || "").toLowerCase().trim() === "ingredients" ||
        (c.name || "").trim() === "المكونات الخام";
      return !isIngr && c.active !== false;
    });

    const cats: PosCategory[] = [
      { id: "all", label: "All", imageUrl: patriaLogo, image: patriaLogo },
      ...filteredCategories.map((c) => {
        const catImage = (c as any).image || c.imageUrl || "";
        return {
          id: (c.name || "").toLowerCase().replace(/\s+/g, "-"),
          label: c.name,
          image: catImage,
          imageUrl: catImage,
        };
      }),
    ];
    return cats;
  }, [categories]);

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return posProducts.filter((product) => {
      const matchesCategory =
        activeCategory === "all" || product.category === activeCategory;
      const matchesSearch =
        query.length === 0 || product.name.toLowerCase().includes(query);
      return matchesCategory && matchesSearch;
    });
  }, [activeCategory, search, posProducts]);

  const totals = useMemo(() => {
    const base = computeTotals(cartItems);
    if (!appliedDiscountInfo || appliedDiscountInfo.amount <= 0) {
      return base;
    }
    const discountAmt = Math.min(base.total, appliedDiscountInfo.amount);
    const finalTotal =
      appliedDiscountInfo.serverTotal != null && Number.isFinite(appliedDiscountInfo.serverTotal)
        ? appliedDiscountInfo.serverTotal
        : Math.max(0, base.total - discountAmt);

    return {
      ...base,
      discount: discountAmt,
      total: finalTotal,
    };
  }, [cartItems, appliedDiscountInfo]);
  const cartProductIds = useMemo(
    () => cartItems.map((item) => item.productId),
    [cartItems],
  );
  const resolvedTable = selectedTable;
  const resolvedTableId = useMemo(() => {
    if (orderType !== "dine-in" || !selectedTable) return undefined;
    const match = tables?.find(
      (t) =>
        `Table ${t.number}` === selectedTable ||
        `${t.number}` === selectedTable ||
        t._id === selectedTable
    );
    return match?._id || undefined;
  }, [orderType, selectedTable, tables]);

  const newItemsCount = useMemo(() => {
    if (!loadedOrderId) return 0;
    return cartItems.filter((item) => !sentLineIds.has(item.lineId)).length;
  }, [cartItems, loadedOrderId, sentLineIds]);

  const getMissingRequirement = useCallback((): PosGuidanceStep | null => {
    if (!isShiftActive) return "shift";
    if (orderType === "dine-in" && !selectedTable) return "table";
    if (cartItems.length === 0) return "products";
    return null;
  }, [cartItems.length, isShiftActive, orderType, selectedTable]);

  const validateOrderRequirements = (
    action: "send" | "checkout" | "employee",
  ) => {
    const missingStep = getMissingRequirement();
    if (!missingStep) return true;

    const message =
      missingStep === "shift"
        ? action === "send"
          ? t("Please open a shift before sending orders to kitchen")
          : action === "employee"
            ? t("Please open a shift before deducting from employee account")
            : t("Please open a shift before proceeding to checkout")
        : missingStep === "table"
          ? action === "send"
            ? t("Please select a table before sending to kitchen")
            : t("Please select a table before proceeding")
          : t("Cart is empty");
    showErrorToast(message);
    setGuidanceStep(missingStep);
    return false;
  };

  useEffect(() => {
    if (guidanceStep) {
      const missingRequirement = getMissingRequirement();
      if (missingRequirement !== guidanceStep) {
        setGuidanceStep(missingRequirement);
      }
    }
  }, [getMissingRequirement, guidanceStep]);

  // --- Cart mutations -------------------------------------------------------

  const removeItem = (lineId: string) =>
    setCartItems((prev) => prev.filter((item) => item.lineId !== lineId));

  const updateQty = (lineId: string, delta: number) =>
    setCartItems((prev) =>
      prev
        .map((item) =>
          item.lineId === lineId
            ? { ...item, qty: item.qty + delta }
            : item,
        )
        .filter((item) => item.qty > 0),
    );

  const toggleExtra = (lineId: string, extraId: string) =>
    setCartItems((prev) =>
      prev.map((item) =>
        item.lineId === lineId
          ? {
            ...item,
            extras: item.extras.map((extra) =>
              extra.id === extraId
                ? { ...extra, selected: !extra.selected }
                : extra,
            ),
          }
          : item,
      ),
    );

  // --- Product customization ------------------------------------------------

  /** Recipe lookup triggered whenever a product is chosen in the POS grid. */
  const loadProductRecipe = useCallback(async (productId: string) => {
    const cached = recipeCacheRef.current[productId];
    if (cached) return cached;

    const recipeItems = await getRecipeItems(productId);
    recipeCacheRef.current[productId] = recipeItems;
    return recipeItems;
  }, []);

  const openCustomize = async (product: PosProduct) => {
    const requestId = ++customizeRequestRef.current;
    const recipe = await loadProductRecipe(product.id);
    if (requestId !== customizeRequestRef.current) return;

    setCustomizeProduct({ ...product, recipe });
    setEditingLine(null);
    setCustomizeOpen(true);
  };

  const openEdit = async (lineId: string) => {
    const line = cartItems.find((item) => item.lineId === lineId);
    if (!line) return;

    const requestId = ++customizeRequestRef.current;
    const recipe = await loadProductRecipe(line.productId);
    if (requestId !== customizeRequestRef.current) return;

    const rawProduct = posProducts.find((p) => p.id === line.productId);

    setCustomizeProduct({
      id: line.productId,
      name: line.name,
      price: rawProduct?.price ?? line.unitPrice,
      originalPrice: rawProduct?.originalPrice,
      category: rawProduct?.category ?? "",
      imageUrl: rawProduct?.imageUrl ?? "",
      extras: line.extras.map(({ id, name, price }) => ({ id, name, price })),
      variantGroups: rawProduct?.variantGroups ?? [],
      recipe,
    });
    setEditingLine(line);
    setCustomizeOpen(true);
  };

  const confirmCustomize = ({
    extras,
    instructions,
    qty,
    excludedIngredients,
    unitPrice,
    variants,
    selectedVariants,
  }: {
    extras: CartExtra[];
    instructions: string;
    qty: number;
    excludedIngredients?: Array<{ productId: string; name: string }>;
    unitPrice?: number;
    variants?: Array<{ name: string; option: string; price?: number }>;
    selectedVariants?: Record<string, string>;
  }) => {
    if (!customizeProduct) return;

    const resolvedUnitPrice =
      typeof unitPrice === "number" ? unitPrice : customizeProduct.price;

    if (editingLine) {
      const lineId = editingLine.lineId;
      setCartItems((prev) =>
        prev.map((item) =>
          item.lineId === lineId
            ? {
                ...item,
                unitPrice: resolvedUnitPrice,
                extras,
                instructions,
                qty,
                excludedIngredients,
                variants,
                selectedVariants,
              }
            : item,
        ),
      );
    } else {
      setCartItems((prev) => [
        ...prev,
        {
          lineId: nextLineId(),
          productId: customizeProduct.id,
          name: customizeProduct.name,
          unitPrice: resolvedUnitPrice,
          qty,
          extras,
          instructions,
          excludedIngredients,
          variants,
          selectedVariants,
        },
      ]);
      // Adding a new product to an already-loaded pending order means there's
      // something new to send to the kitchen — flip the cart back to that state.
      if (loadedOrderId) setSentToKitchen(false);
    }

    setCustomizeOpen(false);
  };

  const formatOrderItems = (items: CartItem[]) =>
    items.map((item) => {
      const activeExtras = (item.extras || []).filter((e) => e.selected);
      // item.unitPrice is the base/variant price only (see
      // ProductCustomizeDialog's `unitPrice` calc) — extras are tracked
      // separately as `selectedExtras` metadata. The backend's order total
      // is computed purely from `price * quantity` (computeOrderPricing in
      // orderController.js), so sending the bare unitPrice here silently
      // dropped every extra's cost from the order total.
      const extrasTotal = activeExtras.reduce((sum, e) => sum + (e.price || 0), 0);
      return {
        productId: item.productId,
        name: item.name,
        quantity: item.qty,
        price: item.unitPrice + extrasTotal,
        notes: extractCleanItemNotes(item.instructions, item.variants) || undefined,
        ...(item.variants && item.variants.length > 0
          ? {
              selectedVariants: item.variants.map((v) => ({
                group: v.name,
                option: v.option,
                priceAdjustment: v.price || 0,
              })),
            }
          : {}),
        ...(activeExtras.length > 0
          ? {
              selectedExtras: activeExtras.map((e) => ({
                id: e.id,
                name: e.name,
                price: e.price,
              })),
            }
          : {}),
        ...(item.excludedIngredients && item.excludedIngredients.length > 0
          ? { excludedIngredients: item.excludedIngredients }
          : {}),
      };
    });

  const handleTableChange = async (newTable: string) => {
    setSelectedTable(newTable);
    if (!newTable) {
      setCustomerCount(0);
      setLoadedOrderId(null);
      setSentLineIds(new Set());
      return;
    }
    const match = tables?.find(
      (t) => `Table ${t.number}` === newTable || `${t.number}` === newTable || t._id === newTable
    );
    if (match && typeof match.capacity === "number" && match.capacity > 0) {
      setCustomerCount(match.capacity);
    } else {
      setCustomerCount(1);
    }

    if (match && match.status !== "available" && (cartItems.length === 0 || loadedOrderId)) {
      try {
        const res = await getOrders({
          source: "pos",
          paymentStatus: "pending",
          type: "dine_in",
          tableNumber: match.number,
          limit: 50,
        });
        const raw: any[] = res.data ?? res.orders ?? [];
        const tableNum = match.number;
        const targetOrder = raw.find((o) => {
          const oTable = o.address || o.customer?.address || "";
          return (
            o.tableId === match._id ||
            o.tableNumber === tableNum ||
            oTable === `Table ${tableNum}` ||
            oTable === `${tableNum}` ||
            oTable === newTable
          );
        });

        if (targetOrder) {
          setLoadedOrderId(targetOrder._id);
          setOrderType("dine-in");
          const targetCap =
            targetOrder.guestCount ||
            targetOrder.customerCount ||
            targetOrder.numberOfCustomers;
          if (targetCap && targetCap > 0) {
            setCustomerCount(targetCap);
          } else if (match && typeof match.capacity === "number" && match.capacity > 0) {
            setCustomerCount(match.capacity);
          }
          if (targetOrder.customerName || targetOrder.customer?.name) {
            setCustomer(targetOrder.customerName || targetOrder.customer?.name);
          }
          if (targetOrder.customerPhone || targetOrder.customer?.phone) {
            setCustomerPhone(targetOrder.customerPhone || targetOrder.customer?.phone);
          }
          const targetCustomerId =
            typeof targetOrder.customerId === "object"
              ? targetOrder.customerId?._id || targetOrder.customerId?.id
              : targetOrder.customerId;
          setCustomerId(
            String(
              targetCustomerId ||
                targetOrder.customer?._id ||
                targetOrder.customer?.id ||
                "",
            ),
          );
          if (targetOrder.notes || targetOrder.note) {
            setNotes(targetOrder.notes || targetOrder.note);
          }
          if (targetOrder.items && targetOrder.items.length > 0) {
            const loadedItems: CartItem[] = targetOrder.items.map(
              (item: any): CartItem => {
                const extras = (item.selectedExtras || []).map((e: any) => ({
                  id: e._id || e.id || String(Math.random()),
                  name: e.name || "",
                  price: Number(e.price) || 0,
                  selected: true,
                }));
                const rawUnitPrice = Number(
                  item.price ?? item.productId?.price ?? item.product?.price ?? 0,
                );
                const extrasPerUnit = extras.reduce(
                  (sum: number, extra: CartExtra) => sum + extra.price,
                  0,
                );
                const selectedVariants = item.selectedVariants || [];
                return {
                  lineId: nextLineId(),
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
                  extras,
                  instructions: extractCleanItemNotes(
                    item.notes,
                    selectedVariants.map((v: any) => ({
                      group: v.group || v.groupName || "",
                      option: v.option || v.optionName || "",
                    })),
                  ),
                  variants: selectedVariants.map((v: any) => ({
                    name: v.group || v.groupName || "",
                    option: v.option || v.optionName || "",
                    price: Number(v.priceAdjustment || v.price || 0),
                  })),
                  excludedIngredients: Array.isArray(item.excludedIngredients)
                    ? item.excludedIngredients
                    : [],
                };
              },
            );
            setCartItems(loadedItems);
            setSentLineIds(new Set(loadedItems.map((item: CartItem) => item.lineId)));
          } else {
            setSentLineIds(new Set());
          }

          const discAmt = Number(targetOrder.discountAmount || targetOrder.discount || 0);
          if (discAmt > 0) {
            setAppliedDiscountInfo({
              name:
                targetOrder.discountReason?.replace(/^Cashier discount:\s*/i, "").trim() ||
                (targetOrder.discountValue
                  ? targetOrder.discountType === "fixed"
                    ? formatEgp(Number(targetOrder.discountValue))
                    : `${targetOrder.discountValue}%`
                  : "Discount"),
              discountType:
                targetOrder.discountType === "fixed" ? "fixed" : "percentage",
              value: Number(targetOrder.discountValue) || 0,
              amount: discAmt,
              serverTotal: Number(targetOrder.total),
              serverGross: Number(targetOrder.gross),
            });
          } else {
            setAppliedDiscountInfo(null);
          }

          setSentToKitchen(true);
        }
      } catch (err) {
        console.error("Failed to auto-load pending order for table:", err);
        showErrorToast(t("Failed to load order"));
      }
    } else if (match && match.status === "available" && loadedOrderId) {
      setLoadedOrderId(null);
      setSentLineIds(new Set());
      setSentToKitchen(false);
    }
  };

  // --- Order completion -----------------------------------------------------

  const completeOrder = () => {
    setCartItems([]);
    setNotes("");
    setCustomer("");
    setCustomerPhone("");
    setCustomerId("");
    setHasSearchedCustomer(false);
    setSelectedTable("");
    setCustomerCount(0);
    setSentToKitchen(false);
    setLoadedOrderId(null);
    setSentLineIds(new Set());
    setAppliedDiscountInfo(null);
    setPendingDiscountRequest(null);
    setIsAwaitingApprovalOpen(false);
  };

  const handleSendToKitchen = async () => {
    if (!validateOrderRequirements("send")) return;

    if (loadedOrderId) {
      const newItems = cartItems.filter((item) => !sentLineIds.has(item.lineId));
      if (newItems.length > 0) {
        try {
          await updateOrderItems(loadedOrderId, formatOrderItems(cartItems));
          showSuccessToast("Sent to kitchen");
        } catch {
          showErrorToast("Failed to send items to kitchen");
          return;
        }
      }
    } else {
      // Brand-new dine-in order: actually create it now so the kitchen board
      // and Pending Orders pick it up. Payment method is set later at checkout.
      try {
        const { createOrder } = await import("@/features/orders/api/ordersApi");
        await createOrder({
          type: orderType === "dine-in" ? "dine_in" : "takeaway",
          source: "pos",
          tableId: resolvedTableId,
          customerId: customerId || undefined,
          customerName: customer || "Walk-in Customer",
          customerPhone: customerPhone || undefined,
          address: orderType === "dine-in" ? resolvedTable : undefined,
          items: formatOrderItems(cartItems),
          notes: notes || undefined,
          guestCount: orderType === "dine-in" && customerCount > 0 ? customerCount : undefined,
        });
        showSuccessToast("Sent to kitchen");
      } catch (err: any) {
        showErrorToast(err?.response?.data?.message || "Failed to send order to kitchen");
        return;
      }
    }

    // Free up the screen for the next order immediately — payment for a
    // dine-in table happens later (from Pending Orders), it shouldn't block
    // starting a new order. Also avoids a stale loadedOrderId lingering
    // across a table switch and silently merging the next table's items
    // into this one's order.
    finishWithReceipt("cash", totals.total, null, "order");
  };

  const handleCheckout = async () => {
    if (!validateOrderRequirements("checkout")) return;

    // 1. Only check pending discount requests if an existing order is loaded (not a brand-new order)
    if (loadedOrderId) {
      if (pendingDiscountRequest && pendingDiscountRequest.status === "pending") {
        const raw = pendingDiscountRequest.orderId;
        const targetReqOrderId =
          typeof raw === "object" ? raw?._id || raw?.id || raw?.orderId : raw;
        if (
          targetReqOrderId &&
          String(targetReqOrderId).toLowerCase() === String(loadedOrderId).toLowerCase()
        ) {
          setIsAwaitingApprovalOpen(true);
          return;
        }
      }

      // 2. Query backend to verify if this specific loaded order has a pending request
      try {
        const myRequests = await cashierDiscountsApi.getMyDiscountRequests();
        const activeReq = myRequests.find((r) => {
          if (r.status !== "pending") return false;
          const raw = r.orderId;
          if (typeof raw === "string") {
            return String(raw).toLowerCase() === String(loadedOrderId).toLowerCase();
          }
          if (typeof raw === "object" && raw) {
            const ids = [raw._id, raw.id, raw.orderId]
              .filter(Boolean)
              .map((x) => String(x).toLowerCase());
            return ids.includes(String(loadedOrderId).toLowerCase());
          }
          return false;
        });

        if (activeReq) {
          setPendingDiscountRequest(activeReq);
          setIsAwaitingApprovalOpen(true);
          return;
        }
      } catch (err) {
        console.error("Error checking pending discount for order:", err);
      }
    }

    setPaymentOpen(true);
  };

  const handleCancelPendingDiscount = async () => {
    const reqId = pendingDiscountRequest?._id || pendingDiscountRequest?.id;
    if (!reqId) {
      setIsAwaitingApprovalOpen(false);
      return;
    }

    try {
      setIsCancellingDiscount(true);
      await cashierDiscountsApi.cancelDiscountRequest(reqId);
      broadcastDiscountEvent("discount_request_cancelled", {
        id: reqId,
        orderId: loadedOrderId,
      });
      showSuccessToast(t("Discount request cancelled"));
      setPendingDiscountRequest(null);
      setIsAwaitingApprovalOpen(false);
    } catch (err: any) {
      console.error("Failed to cancel discount request:", err);
      showErrorToast(
        err?.response?.data?.message || t("Failed to cancel discount request")
      );
    } finally {
      setIsCancellingDiscount(false);
    }
  };

  const handleEnsureOrderId = async (): Promise<string | null> => {
    if (loadedOrderId) return loadedOrderId;
    if (cartItems.length === 0) return null;

    if (orderType === "dine-in" && !selectedTable) {
      showErrorToast(t("Please select a table before proceeding"));
      return null;
    }

    const { createOrder } = await import("@/features/orders/api/ordersApi");
    const orderItems = formatOrderItems(cartItems);

    try {
      const created: any = await createOrder({
        type: orderType === "dine-in" ? "dine_in" : "takeaway",
        source: "pos",
        tableId: resolvedTableId,
        customerId: customerId || undefined,
        customerName: customer || "Walk-in Customer",
        customerPhone: customerPhone || undefined,
        address: orderType === "dine-in" ? resolvedTable : undefined,
        paymentMethod: "cash",
        items: orderItems,
        notes: notes || undefined,
        guestCount: orderType === "dine-in" && customerCount > 0 ? customerCount : undefined,
      });

      const createdId =
        created?.data?._id ||
        created?.data?.id ||
        created?.order?._id ||
        created?.order?.id ||
        created?._id ||
        created?.id;

      if (createdId) {
        setLoadedOrderId(createdId);
        return createdId;
      }
    } catch (err: any) {
      console.error("Failed to create order for discount:", err);
      showErrorToast(
        err?.response?.data?.message || t("Failed to create order for discount")
      );
    }
    return null;
  };

  const finishWithReceipt = (
    method: string = "cash",
    finalTotal: number = totals.total,
    discountInfo?: {
      name: string;
      discountType?: "percentage" | "fixed";
      value: number;
      discountAmount: number;
    } | null,
    mode: "order" | "payment" = "payment",
    receiptPricing?: PosReceiptPricing,
    receiptRecipient?: { label: string; name: string },
  ) => {
    const generatedNum = `ORD-${Math.floor(100000 + Math.random() * 900000)}`;
    setOrderNumber(generatedNum);
    setOrderConfirmedData({
      orderNumber: generatedNum,
      totalAmount: receiptPricing?.total ?? finalTotal,
      customerName: receiptRecipient?.name || customer || "Walk-in Customer",
      customerLabel: receiptRecipient?.label,
      customerPhone: customerPhone || undefined,
      orderType,
      selectedTable: resolvedTable,
      cartItems: [...cartItems],
      paymentMethod: method,
      guestCount: customerCount,
      mode,
      notes: notes || undefined,
      subtotal: receiptPricing?.subtotal ?? totals.subtotal,
      extras: receiptPricing?.extras ?? totals.extras,
      tax: receiptPricing?.tax ?? totals.tax,
      discount:
        receiptPricing?.discount ??
        discountInfo?.discountAmount ??
        totals.discount ??
        0,
      discountName: discountInfo?.name
        ? `${discountInfo.discountType === "fixed" ? formatEgp(discountInfo.value) : `${discountInfo.value}%`} ${discountInfo.name}`
        : appliedDiscountInfo?.name
          ? `${appliedDiscountInfo.discountType === "fixed" ? formatEgp(appliedDiscountInfo.value) : `${appliedDiscountInfo.value}%`} ${appliedDiscountInfo.name}`
          : undefined,
    });
    if (discountInfo) {
      setAppliedDiscountInfo({
        name: discountInfo.name,
        discountType: discountInfo.discountType || "percentage",
        value: discountInfo.value,
        amount: discountInfo.discountAmount,
      });
    }
    setOrderConfirmedOpen(true);
  };

  const confirmPayment = async (
    method: PaymentMethod,
    discountInfo?: {
      id: string;
      name: string;
      discountType?: "percentage" | "fixed";
      value: number;
      discountAmount: number;
    }
  ) => {
    if (cartItems.length === 0) return;

    if (orderType === "dine-in" && !selectedTable) {
      showErrorToast(t("Please select a table before proceeding"));
      return;
    }

    const appliedDiscountAmt = discountInfo ? discountInfo.discountAmount : 0;
    const clientTotal = Math.max(0, totals.total - appliedDiscountAmt);

    const { payOrder, createOrder } = await import("@/features/orders/api/ordersApi");

    // The backend is the source of truth for the discounted total — a
    // manager-approved discount is already applied to order.total /
    // order.discountAmount server-side. Prefer those over the client-side
    // estimate so the receipt and the shift tape always match what was
    // actually charged.
    const resolveFromServerOrder = (
      resp: any,
      fallbackResp?: any,
    ): {
      total: number;
      discountInfo?: {
        name: string;
        value: number;
        discountAmount: number;
        discountType?: "percentage" | "fixed";
      };
      receiptPricing: PosReceiptPricing;
    } => {
      const unwrapOrder = (response: any) =>
        response?.order || response?.data?.order || response?.data || response;
      const fallbackOrder = fallbackResp ? unwrapOrder(fallbackResp) : {};
      const o = { ...fallbackOrder, ...unwrapOrder(resp) };
      const readAmount = (value: unknown): number | undefined => {
        if (value === null || value === undefined || value === "") return undefined;
        const amount = Number(value);
        return Number.isFinite(amount) ? amount : undefined;
      };
      const responseExtras = readAmount(o?.extras);
      const itemExtras = Array.isArray(o?.items)
        ? o.items.reduce((sum: number, item: any) => {
            const lineExtras = Array.isArray(item?.selectedExtras)
              ? item.selectedExtras.reduce(
                  (lineSum: number, extra: any) =>
                    lineSum + (readAmount(extra?.price) ?? 0),
                  0,
                )
              : 0;
            return sum + lineExtras * (readAmount(item?.quantity) ?? 1);
          }, 0)
        : undefined;
      const extrasVal = responseExtras ?? itemExtras ?? 0;
      // o.subtotal is the backend's real subtotal, which already has every
      // selected extra folded into each item's unit price (see
      // formatOrderItems) — showing it as-is next to a separate "Extras"
      // line double-counted the extra on receipts (it was inside the
      // product's own price AND listed again on its own line). Receipts
      // want the product price and the extra price broken out separately,
      // so subtract extrasVal back out for display; the real total (below)
      // is untouched.
      const rawSubtotal = readAmount(o?.subtotal);
      const baseSubtotal = rawSubtotal !== undefined ? Math.max(0, rawSubtotal - extrasVal) : undefined;
      const serverTotal = readAmount(o?.total);
      const serverDiscountAmt = readAmount(o?.discountAmount);
      const hasServerTotal = serverTotal !== undefined && serverTotal >= 0;
      const hasServerDiscount =
        serverDiscountAmt !== undefined && serverDiscountAmt > 0;
      return {
        total: hasServerTotal ? serverTotal : clientTotal,
        receiptPricing: {
          subtotal: baseSubtotal,
          extras: extrasVal,
          tax: readAmount(o?.tax),
          discount: readAmount(o?.discountAmount ?? o?.discount),
          total: readAmount(o?.total),
        },
        discountInfo: hasServerDiscount
          ? {
              name:
                discountInfo?.name ||
                o?.discountReason ||
                t("Discount"),
              value:
                readAmount(o?.discountValue) ??
                discountInfo?.value ??
                0,
              discountAmount: serverDiscountAmt,
              discountType:
                o?.discountType === "fixed"
                  ? "fixed"
                  : o?.discountType === "percentage"
                    ? "percentage"
                    : discountInfo?.discountType || "percentage",
            }
          : discountInfo,
      };
    };

    // If this is a loaded pending order → pay it via PATCH /orders/{id}/pay
    if (loadedOrderId) {
      setPendingCreatePayload({ method });
      try {
        const payResp = await payOrder(loadedOrderId, method);
        const {
          total: finalTotal,
          discountInfo: receiptDiscount,
          receiptPricing,
        } =
          resolveFromServerOrder(payResp);
        setLoadedOrderId(null);
        setPendingCreatePayload(null);
        setPaymentOpen(false);
        setShiftOrders((prev) => [...prev, { method, total: finalTotal }]);
        showSuccessToast("Payment confirmed");
        finishWithReceipt(method, finalTotal, receiptDiscount, "payment", receiptPricing);
      } catch (err: any) {
        setPendingCreatePayload(null);
        const errMsg =
          err?.response?.data?.message ||
          err?.message ||
          "Failed to complete order payment";
        showErrorToast(errMsg);
      }
      return;
    }

    const orderItems = formatOrderItems(cartItems);

    // Brand new POS order: create it and pay via PATCH /orders/{id}/pay
    setPendingCreatePayload({ method });
    try {
      const created: any = await createOrder({
        type: orderType === "dine-in" ? "dine_in" : "takeaway",
        source: "pos",
        tableId: resolvedTableId,
        customerId: customerId || undefined,
        customerName: customer || "Walk-in Customer",
        customerPhone: customerPhone || undefined,
        address: orderType === "dine-in" ? resolvedTable : undefined,
        paymentMethod: method,
        items: orderItems,
        notes: notes || undefined,
        guestCount: orderType === "dine-in" && customerCount > 0 ? customerCount : undefined,
      });

      const createdId =
        created?.data?._id ||
        created?.data?.id ||
        created?.order?._id ||
        created?.order?.id ||
        created?._id ||
        created?.id;

      let payResp: any = null;
      if (createdId) {
        payResp = await payOrder(createdId, method);
      }
      const {
        total: finalTotal,
        discountInfo: receiptDiscount,
        receiptPricing,
      } =
        resolveFromServerOrder(payResp, created);

      setPendingCreatePayload(null);
      setPaymentOpen(false);
      setShiftOrders((prev) => [...prev, { method, total: finalTotal }]);
      showSuccessToast("Payment confirmed");
      finishWithReceipt(method, finalTotal, receiptDiscount, "payment", receiptPricing);
    } catch (err: any) {
      setPendingCreatePayload(null);
      const errMsg =
        err?.response?.data?.message ||
        err?.message ||
        "Failed to complete order payment";
      showErrorToast(errMsg);
    }
  };

  const confirmStaffOrder = async (data: StaffOrderConfirmationData) => {
    setSelectStaffOpen(false);
    const receiptRecipient = { label: "Employee", name: data.staffName };

    if (!validateOrderRequirements("checkout")) return;

    // Creates a real order billed to the selected staff member's account
    // (billedToStaffId, distinct from staffId which just records who rang
    // it up) — it stays paymentStatus:"pending" until settled later from
    // the Employee Accounts panel, exactly like any other unpaid POS order.
    const { createOrder } = await import("@/features/orders/api/ordersApi");
    const orderItems = formatOrderItems(cartItems);

    let createdId: string | undefined;
    try {
      const created: any = await createOrder({
        type: orderType === "dine-in" ? "dine_in" : "takeaway",
        source: "pos",
        tableId: resolvedTableId,
        customerId: customerId || undefined,
        customerName: customer || "Walk-in Customer",
        customerPhone: customerPhone || undefined,
        address: orderType === "dine-in" ? resolvedTable : undefined,
        billedToStaffId: data.staffId,
        items: orderItems,
        notes: notes || undefined,
        guestCount: orderType === "dine-in" && customerCount > 0 ? customerCount : undefined,
      });

      createdId =
        created?.data?._id ||
        created?.data?.id ||
        created?.order?._id ||
        created?.order?.id ||
        created?._id ||
        created?.id;
    } catch (err: any) {
      showErrorToast(
        err?.response?.data?.message || t("Failed to create order for employee account")
      );
      return;
    }

    if (!createdId) {
      showErrorToast(t("Failed to create order for employee account"));
      return;
    }

    // "Without discount" — the order is already created and billed; nothing left to do.
    if (data.discountType === "without_discount") {
      setShiftOrders((prev) => [...prev, { method: "cash" as PaymentMethod, total: totals.total }]);
      showSuccessToast(t("Deducted from employee account"));
      finishWithReceipt(
        "employee_account",
        totals.total,
        null,
        "payment",
        undefined,
        receiptRecipient,
      );
      return;
    }

    try {
      const result = await cashierDiscountsApi.requestOrderDiscount({
        orderId: createdId,
        discountType: data.discountType,
        discountValue: data.discountValue,
        reason: `${t("Employee Discount")} (${data.staffName})`,
        supervisorEmail: data.supervisorEmail,
        supervisorPassword: data.supervisorPassword,
      });

      if (result.status === "applied" && result.order) {
        const parsedTotal = Number(result.order.total);
        const finalTotal = Number.isFinite(parsedTotal) ? parsedTotal : totals.total;
        const discountAmount = Number(result.order.discountAmount) || 0;
        setShiftOrders((prev) => [...prev, { method: "cash" as PaymentMethod, total: finalTotal }]);
        showSuccessToast(
          data.discountType === "percentage"
            ? `${t("Deducted from employee account")} (${data.discountValue}% ${t("discount applied")})`
            : `${t("Deducted from employee account")} (${discountAmount.toFixed(2)} EGP ${t("discount applied")})`
        );
        finishWithReceipt(
          "employee_account",
          finalTotal,
          {
            name: `${t("Employee Discount")} (${data.staffName})`,
            discountType: data.discountType,
            value: data.discountValue,
            discountAmount,
          },
          "payment",
          undefined,
          receiptRecipient,
        );
      } else {
        // Pending manager approval — the order is already placed and billed
        // to the staff member's account at its full (undiscounted) price;
        // the total updates on its own once a manager approves the request
        // from the Discount Requests panel.
        setShiftOrders((prev) => [...prev, { method: "cash" as PaymentMethod, total: totals.total }]);
        showSuccessToast(t("Order placed — discount awaiting manager approval"));
        finishWithReceipt(
          "employee_account",
          totals.total,
          null,
          "payment",
          undefined,
          receiptRecipient,
        );
      }
    } catch (err: any) {
      showErrorToast(
        err?.response?.data?.message || t("Failed to apply employee discount")
      );
      // The order itself was already created successfully — still show the
      // receipt at full price rather than leaving the cashier stuck with a
      // placed order and no confirmation screen.
      setShiftOrders((prev) => [...prev, { method: "cash" as PaymentMethod, total: totals.total }]);
      finishWithReceipt(
        "employee_account",
        totals.total,
        null,
        "payment",
        undefined,
        receiptRecipient,
      );
    }
  };

  const handleReceiptClose = (open: boolean) => {
    setReceiptOpen(open);
    if (!open) {
      completeOrder();
    }
  };

  // --- Sidebar actions ------------------------------------------------------

  const handleOrderTypeChange = (type: OrderType) => {
    setOrderType(type);
    if (loadedOrderId) {
      setSentToKitchen(newItemsCount === 0);
    } else {
      setSentToKitchen(false);
    }
  };

  const handleDeductFromEmployee = () => {
    if (!validateOrderRequirements("employee")) return;
    setSelectStaffOpen(true);
  };

  const payEmployeeAccount = (account: EmployeeAccount) => {
    setPayAccount(account);
    setPaymentRegOpen(true);
  };

  const handleConfirmPaymentRegistration = async (amount: number, method: string) => {
    const account = payAccount;
    setPaymentRegOpen(false);
    if (!account) return;

    // The backend only supports paying off a whole order at a time, so settle
    // this employee's oldest unpaid orders one by one until the entered
    // amount is used up — this is what actually deducts from what's owed,
    // instead of just showing a toast with no effect on the account.
    const backendMethod = method.toLowerCase().startsWith("cash")
      ? "cash"
      : method.toLowerCase().startsWith("mix")
        ? "mix"
        : "card";

    const { payOrder } = await import("@/features/orders/api/ordersApi");

    // Half a piaster of tolerance so paying the exact displayed "remaining"
    // total (a value that's itself a sum of floats) doesn't fail to cover
    // the last order due to binary floating-point rounding.
    const EPSILON = 0.005;
    let remainingToApply = amount;
    let settledTotal = 0;
    for (const order of account.pendingOrders) {
      if (remainingToApply + EPSILON < order.total) break;
      try {
        await payOrder(order.id, backendMethod);
        settledTotal += order.total;
        remainingToApply -= order.total;
      } catch {
        break;
      }
    }

    if (settledTotal > 0) {
      setEmployeeAccountsRefreshKey((key) => key + 1);
      showSuccessToast(
        `Settled EGP ${settledTotal.toFixed(2)} of ${account.name}'s account (${method})`,
      );
    } else {
      showErrorToast(
        "Amount is less than the account's oldest unpaid order — nothing was settled",
      );
    }

  };

  const selectPendingOrder = (order: PendingOrder) => {
    setOrderType("dine-in");
    setSelectedTable(order.table);
    setSentToKitchen(true);
    setLoadedOrderId(order.id);

    // Resolve table capacity / customer count
    const match = tables?.find(
      (t) => `Table ${t.number}` === order.table || `${t.number}` === order.table || t._id === order.table
    );
    const tableCap = match && typeof match.capacity === "number" && match.capacity > 0 ? match.capacity : 1;
    const resolvedCap = (order.guestCount && order.guestCount > 0)
      ? order.guestCount
      : (order.customerCount && order.customerCount > 0)
        ? order.customerCount
        : tableCap;

    setCustomerCount(resolvedCap);

    if (order.customerName) {
      setCustomer(order.customerName);
    }
    if (order.customerPhone) {
      setCustomerPhone(order.customerPhone);
    }
    setCustomerId(order.customerId || "");
    if (order.notes) {
      setNotes(order.notes);
    }

    if (order.items && order.items.length > 0) {
      const loadedItems: CartItem[] = order.items.map((item: any) => ({
        lineId: nextLineId(),
        productId: item.productId,
        name: item.name,
        unitPrice: item.unitPrice,
        qty: item.qty,
        extras: (item.extras || []).map((e: any) => ({
          ...e,
          selected: true,
        })),
        instructions: item.instructions || "",
        variants: item.variants,
        excludedIngredients: item.excludedIngredients || [],
      }));
      setCartItems(loadedItems);
      // These items already exist on the backend order — only items added after this count as "new"
      setSentLineIds(new Set(loadedItems.map((item) => item.lineId)));
    } else {
      setSentLineIds(new Set());
    }

    const discAmt = Number(order.discountAmount || order.discount || 0);
    if (discAmt > 0) {
      setAppliedDiscountInfo({
        name:
          order.discountReason?.replace(/^Cashier discount:\s*/i, "").trim() ||
          (order.discountValue
            ? order.discountType === "fixed"
              ? formatEgp(Number(order.discountValue))
              : `${order.discountValue}%`
            : "Discount"),
        discountType:
          order.discountType === "fixed" ? "fixed" : "percentage",
        value: Number(order.discountValue) || 0,
        amount: discAmt,
        serverTotal: Number(order.total),
        serverGross: Number(order.gross),
      });
    } else {
      setAppliedDiscountInfo(null);
    }

    setPendingOpen(false);
  };

  const handleSelectPendingRequestOrder = async (
    orderId: string,
    item?: DiscountApprovalRequestItem
  ) => {
    try {
      if (item) {
        setPendingDiscountRequest(item);
      } else {
        cashierDiscountsApi
          .getMyDiscountRequests()
          .then((reqs) => {
            const matched = reqs.find((r) => {
              const reqOrderId =
                typeof r.orderId === "object"
                  ? r.orderId?._id || r.orderId?.id || r.orderId?.orderId
                  : r.orderId;
              return String(reqOrderId) === String(orderId);
            });
            if (matched) {
              setPendingDiscountRequest(matched);
            }
          })
          .catch((e) =>
            console.error("Failed to fetch matching discount request:", e)
          );
      }

      const res = await api.get(`/orders/${orderId}`);
      const o = res.data?.data || res.data?.order || res.data;
      if (!o) return;

      const orderTypeVal: OrderType =
        (o.type || "").toLowerCase() === "takeaway" ? "takeaway" : "dine-in";
      setOrderType(orderTypeVal);
      const requestCustomerId =
        typeof o.customerId === "object"
          ? o.customerId?._id || o.customerId?.id
          : o.customerId;
      setCustomerId(
        String(
          requestCustomerId || o.customer?._id || o.customer?.id || "",
        ),
      );

      const tableVal =
        o.address ||
        o.customer?.address ||
        (o.tableNumber ? `Table ${o.tableNumber}` : "") ||
        "";
      if (tableVal) setSelectedTable(tableVal);

      if (o.customerCount || o.guestCount) {
        setCustomerCount(o.customerCount || o.guestCount);
      }

      setSentToKitchen(true);
      const finalOrderId = o._id || o.id || orderId;
      setLoadedOrderId(finalOrderId);

      if (!item) {
        cashierDiscountsApi
          .getMyDiscountRequests()
          .then((reqs) => {
            const matched = reqs.find((r) => {
              const reqOrderId =
                typeof r.orderId === "object"
                  ? r.orderId?._id || r.orderId?.id || r.orderId?.orderId
                  : r.orderId;
              return (
                String(reqOrderId) === String(finalOrderId) ||
                String(reqOrderId) === String(orderId)
              );
            });
            if (matched) {
              setPendingDiscountRequest(matched);
            }
          })
          .catch(() => {});
      }

      const rawItems = o.items || [];
      if (rawItems.length > 0) {
        const loadedItems = rawItems.map((item: any) => {
          const extras = (item.selectedExtras || []).map((e: any) => ({
            id: e._id || e.id || String(Math.random()),
            name: e.name || "",
            price: Number(e.price) || 0,
            selected: true,
          }));
          const rawUnitPrice = Number(
            item.price ??
              item.unitPrice ??
              item.productId?.price ??
              item.product?.price ??
              0,
          );
          const extrasPerUnit = extras.reduce(
            (sum: number, extra: CartExtra) => sum + extra.price,
            0,
          );
          const selectedVariants = item.selectedVariants || [];
          return {
            lineId: nextLineId(),
            productId:
              item.productId?._id ||
              item.product?._id ||
              String(item.productId || item.product || ""),
            name:
              item.productId?.name ||
              item.product?.name ||
              item.name ||
              "Item",
            unitPrice: Math.max(0, rawUnitPrice - extrasPerUnit),
            qty: item.quantity || item.qty || 1,
            extras,
            instructions: extractCleanItemNotes(
              item.notes,
              selectedVariants.map((v: any) => ({
                group: v.group || v.groupName || "",
                option: v.option || v.optionName || "",
              })),
            ),
            variants: selectedVariants.map((v: any) => ({
              name: v.group || v.groupName || "",
              option: v.option || v.optionName || "",
              price: Number(v.priceAdjustment || v.price || 0),
            })),
            excludedIngredients: Array.isArray(item.excludedIngredients)
              ? item.excludedIngredients
              : [],
          };
        });
        setCartItems(loadedItems);
        setSentLineIds(new Set(loadedItems.map((item: any) => item.lineId)));
      } else {
        setCartItems([]);
        setSentLineIds(new Set());
      }
      showSuccessToast(t("Order loaded into cart"));
    } catch (err) {
      console.error("Failed to load order from pending request:", err);
      showErrorToast(t("Failed to load order"));
    }
  };

  return (
    <>
      {isTableMenuOpen && (
        <div className="fixed inset-0 z-75 bg-black/50 backdrop-blur-[2px] transition-all animate-in fade-in-0 duration-200" aria-hidden="true" />
      )}

      <AvailabilityModal
        open={isAvailabilityOpen}
        onOpenChange={setIsAvailabilityOpen}
      />

      <PosShell
        sidebar={
          <PosSidebar
            orderType={orderType}
            selectedTable={selectedTable}
            tableOptions={tableOptions}
            customerCount={customerCount}
            guidanceStep={guidanceStep}
            shiftOpen={isShiftActive}
            isTakeawayDisabled={Boolean(loadedOrderId && orderType === "dine-in")}
            isDineInDisabled={hasSearchedCustomer}
            onOrderTypeChange={handleOrderTypeChange}
            onTableChange={handleTableChange}
            onCustomerCountChange={setCustomerCount}
            onTableMenuOpenChange={setTableMenuOpen}
            onToggleShift={() => (isShiftActive ? setIsCloseShiftDialogOpen(true) : setIsOpenShiftDialogOpen(true))}
            onOpenPendingOrders={() => setPendingOpen(true)}
            onOpenEmployeeAccounts={() => setEmployeeAccountsOpen(true)}
            onCloseRegister={() => setIsCloseShiftDialogOpen(true)}
            onBackToDashboard={() => navigate("/")}
            onSelectPendingOrder={handleSelectPendingRequestOrder}
          />
        }
        topbar={
          <PosTopbar
            search={search}
            timeLabel={timeLabel}
            onSearchChange={setSearch}
            onAvailabilityClick={() => setIsAvailabilityOpen(true)}
          />
        }
        cart={
          <OrderCart
            orderType={orderType}
            selectedTable={resolvedTable}
            customer={customer}
            customerId={customerId}
            items={cartItems}
            totals={totals}
            notes={notes}
            sentToKitchen={sentToKitchen}
            customerCount={customerCount}
            newItemsCount={newItemsCount}
            isExistingOrder={Boolean(loadedOrderId)}
            discountInfo={appliedDiscountInfo}
            onCustomerChange={setCustomer}
            onCustomerPhoneChange={setCustomerPhone}
            onCustomerFound={(found) => {
              setCustomerId(found.id);
              handleOrderTypeChange("takeaway");
            }}
            onCustomerSelectionChange={(isSelected) => {
              setHasSearchedCustomer(isSelected);
              if (!isSelected) setCustomerId("");
            }}
            onNotesChange={setNotes}
            onRemoveItem={removeItem}
            onUpdateQty={updateQty}
            onToggleExtra={toggleExtra}
            onEditItem={openEdit}
            onSendToKitchen={handleSendToKitchen}
            onCheckout={handleCheckout}
            onDeductFromEmployee={handleDeductFromEmployee}
          />
        }
      >
        <CategoryTabs
          categories={posCategories}
          activeCategory={activeCategory}
          onCategoryChange={setActiveCategory}
        />
        {guidanceStep === "products" && (
          <div className="mt-5">
            <PosGuidanceCard
              title={t("Products required")}
              description={t("Add at least one product to the order to continue.")}
            />
          </div>
        )}
        <div className="mt-5">
          <ProductGrid
            products={filteredProducts}
            cartProductIds={cartProductIds}
            isLoading={isProductsRequestPending || productsLoading.fetch}
            onSelectProduct={openCustomize}
          />
        </div>
      </PosShell>

      <ProductCustomizeDialog
        open={isCustomizeOpen}
        product={customizeProduct}
        editLine={editingLine}
        onOpenChange={setCustomizeOpen}
        onConfirm={confirmCustomize}
      />

      <PaymentDialog
        open={isPaymentOpen}
        total={appliedDiscountInfo?.serverGross || (totals.subtotal + totals.extras + totals.tax)}
        isLoading={isCreatingOrder}
        orderId={loadedOrderId || undefined}
        onEnsureOrderId={handleEnsureOrderId}
        onOpenChange={setPaymentOpen}
        onDiscountApplied={setAppliedDiscountInfo}
        onConfirm={confirmPayment}
      />

      <AwaitingManagerApprovalDialog
        open={isAwaitingApprovalOpen}
        offer={pendingDiscountOffer}
        isLoading={isCancellingDiscount}
        onOpenChange={setIsAwaitingApprovalOpen}
        onCancelRequest={handleCancelPendingDiscount}
      />

      <ReceiptDialog
        open={isReceiptOpen}
        orderNumber={orderNumber}
        orderType={orderType}
        table={resolvedTable}
        items={cartItems}
        totals={totals}
        discountInfo={appliedDiscountInfo}
        customerName={orderConfirmedData?.customerName || customer || undefined}
        customerPhone={customerPhone || undefined}
        customerLabel={orderConfirmedData?.customerLabel}
        onOpenChange={handleReceiptClose}
      />

      <OrderConfirmedDialog
        open={isOrderConfirmedOpen}
        onOpenChange={(open) => {
          setOrderConfirmedOpen(open);
          if (!open) completeOrder();
        }}
        orderNumber={orderConfirmedData?.orderNumber || orderNumber}
        totalAmount={orderConfirmedData?.totalAmount || totals.total}
        customerName={orderConfirmedData?.customerName || customer || "Walk-in Customer"}
        customerLabel={orderConfirmedData?.customerLabel}
        customerPhone={orderConfirmedData?.customerPhone || customerPhone || undefined}
        orderType={orderConfirmedData?.orderType || orderType}
        selectedTable={orderConfirmedData?.selectedTable || resolvedTable}
        cartItems={orderConfirmedData?.cartItems || cartItems}
        paymentMethod={orderConfirmedData?.paymentMethod || "cash"}
        guestCount={orderConfirmedData?.guestCount || customerCount}
        mode={orderConfirmedData?.mode || "payment"}
        notes={orderConfirmedData?.notes || notes || undefined}
        subtotal={orderConfirmedData?.subtotal ?? totals.subtotal}
        extras={orderConfirmedData?.extras ?? totals.extras}
        tax={orderConfirmedData?.tax ?? totals.tax}
        discount={orderConfirmedData?.discount ?? totals.discount}
        discountName={
          orderConfirmedData?.discountName ??
          (appliedDiscountInfo?.name
            ? `${appliedDiscountInfo.discountType === "fixed" ? formatEgp(appliedDiscountInfo.value) : `${appliedDiscountInfo.value}%`} ${appliedDiscountInfo.name}`
            : undefined)
        }
        onNewOrder={completeOrder}
      />

      <SelectStaffDialog
        open={isSelectStaffOpen}
        orderType={orderType}
        onOpenChange={setSelectStaffOpen}
        onConfirm={confirmStaffOrder}
      />

      <EmployeeAccountsDialog
        open={isEmployeeAccountsOpen}
        refreshKey={employeeAccountsRefreshKey}
        onOpenChange={setEmployeeAccountsOpen}
        onPay={payEmployeeAccount}
      />

      <PaymentRegistrationDialog
        open={isPaymentRegOpen}
        onOpenChange={setPaymentRegOpen}
        onConfirm={handleConfirmPaymentRegistration}
      />

      <PendingOrdersDialog
        open={isPendingOpen}
        onOpenChange={setPendingOpen}
        onSelectOrder={selectPendingOrder}
        onNewOrder={() => setPendingOpen(false)}
      />

      <ShiftSummaryDialog
        open={isShiftSummaryOpen}
        onOpenChange={setShiftSummaryOpen}
        shiftId={summaryShiftId}
        shiftOrders={shiftOrders}
      />

      <OpenShiftDialog
        open={isOpenShiftDialogOpen}
        isLoading={shiftsLoading.open}
        onOpenChange={setIsOpenShiftDialogOpen}
        onConfirm={handleOpenShiftConfirm}
      />

      <CloseShiftDialog
        open={isCloseShiftDialogOpen}
        isLoading={shiftsLoading.close}
        onOpenChange={setIsCloseShiftDialogOpen}
        onConfirm={handleCloseShiftConfirm}
      />
    </>
  );
};

export default PosPage;
