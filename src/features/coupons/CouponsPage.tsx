import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CircleX,
  Plus,
  Ticket,
  CircleCheckBig,
  CheckCheck,
} from "lucide-react";
import HeaderLayout from "@/layouts/HeaderLayout";
import DefaultButton from "@/shared/components/DefaultButton";
import OverviewCard from "@/shared/components/OverviewCard";
import SearchInputField from "@/shared/components/SearchInputField";
import DropdownSelect from "@/shared/components/DropdownSelect";
import { showErrorToast, showSuccessToast } from "@/shared/utils/toast";
import type { Coupon } from "./types";
import { couponsApi, type CouponRecord, type CouponWriteRequest } from "./api/couponsApi";
import CouponsTable from "./components/CouponsTable";
import CreateCouponDialog from "./components/CreateCouponDialog";
import { useTranslation } from "@/shared/i18n/useTranslation";

const CATEGORY_OPTIONS = [
  { label: "All Types", value: "all" },
  { label: "Percentage (%)", value: "percentage" },
  { label: "Fixed Price (EGP)", value: "fixed" },
];

const mapCoupon = (c: CouponRecord): Coupon => {
  if (!c._id) {
    throw new Error("Coupon response did not contain an id");
  }
  return {
    id: c._id,
    code: c.code,
    discountType: c.discountType,
    discountValue: c.discountValue,
    minOrderAmount: c.minOrderAmount ?? 0,
    usageLimit: c.maxUses ?? 0,
    usedCount: c.usedCount ?? 0,
    startDate: c.startDate?.slice(0, 10) ?? "",
    endDate: c.expiryDate?.slice(0, 10) ?? "",
    isActive: c.isActive,
  };
};

const toCouponWriteRequest = (coupon: Coupon): CouponWriteRequest => ({
  code: coupon.code,
  discountType: coupon.discountType,
  discountValue: coupon.discountValue,
  minOrderAmount: coupon.minOrderAmount,
  maxUses: coupon.usageLimit === 0 ? null : coupon.usageLimit,
  ...(coupon.startDate ? { startDate: coupon.startDate } : {}),
  ...(coupon.endDate ? { expiryDate: coupon.endDate } : {}),
  isActive: coupon.isActive,
});

const getCouponErrorMessage = (error: unknown, fallback: string): string => {
  if (error instanceof Error && "response" in error) {
    const response = error.response;
    if (typeof response === "object" && response !== null && "data" in response) {
      const data = response.data;
      if (
        typeof data === "object" &&
        data !== null &&
        "message" in data &&
        typeof data.message === "string"
      ) {
        return data.message;
      }
    }
  }
  return error instanceof Error ? error.message : fallback;
};

const CouponsPage = () => {
  const { t } = useTranslation();
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<Coupon | undefined>();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [isCategoryMenuOpen, setIsCategoryMenuOpen] = useState(false);

  const fetchCoupons = useCallback(() => {
    setLoading(true);
    couponsApi
      .getAll()
      .then((records) => {
        setCoupons(records.map(mapCoupon));
      })
      .catch((error: unknown) => {
        showErrorToast(getCouponErrorMessage(error, t("Failed to load coupons")));
      })
      .finally(() => setLoading(false));
  }, [t]);

  useEffect(() => {
    fetchCoupons();
  }, [fetchCoupons]);

  const stats = useMemo(
    () => ({
      active: coupons.filter((c) => c.isActive).length,
      usageTimes: coupons.reduce((sum, c) => sum + c.usedCount, 0),
      total: coupons.length,
      inactive: coupons.filter((c) => !c.isActive).length,
    }),
    [coupons],
  );

  const filtered = useMemo(() => {
    return coupons.filter((c) => {
      const matchesSearch = c.code.toLowerCase().includes(search.toLowerCase());
      const matchesCategory = category === "all" || c.discountType === category;
      return matchesSearch && matchesCategory;
    });
  }, [coupons, search, category]);

  const handleOpenCreateDialog = () => {
    setEditingCoupon(undefined);
    setIsDialogOpen(true);
  };

  const handleEditCoupon = (coupon: Coupon) => {
    setEditingCoupon(coupon);
    setIsDialogOpen(true);
  };

  const handleDeleteCoupon = async (couponId: string) => {
    try {
      await couponsApi.delete(couponId);
      setCoupons((prev) => prev.filter((c) => c.id !== couponId));
      showSuccessToast(t("Coupon deleted"));
    } catch (error) {
      showErrorToast(getCouponErrorMessage(error, t("Failed to delete coupon")));
    }
  };

  const handleStatusChange = async (couponId: string, newStatus: boolean) => {
    try {
      const coupon = coupons.find((c) => c.id === couponId);
      if (!coupon) return;
      const updated = await couponsApi.update(couponId, {
        ...toCouponWriteRequest(coupon),
        isActive: newStatus,
      });
      const mapped = mapCoupon(updated);
      setCoupons((prev) =>
        prev.map((c) => (c.id === couponId ? mapped : c)),
      );
      showSuccessToast(t("Coupon status updated"));
    } catch (error) {
      showErrorToast(getCouponErrorMessage(error, t("Failed to update coupon")));
    }
  };

  const handleSaveCoupon = async (coupon: Coupon): Promise<boolean> => {
    try {
      const payload = toCouponWriteRequest(coupon);

      let savedCoupon: CouponRecord;
      if (editingCoupon) {
        savedCoupon = await couponsApi.update(editingCoupon.id, payload);
        showSuccessToast(t("Coupon updated"));
      } else {
        savedCoupon = await couponsApi.create(payload);
        showSuccessToast(t("Coupon created"));
      }
      const mapped = mapCoupon(savedCoupon);
      setCoupons((prev) =>
        editingCoupon
          ? prev.map((item) => (item.id === mapped.id ? mapped : item))
          : [mapped, ...prev],
      );
      setIsDialogOpen(false);
      setEditingCoupon(undefined);
      return true;
    } catch (error) {
      showErrorToast(getCouponErrorMessage(error, t("Failed to save coupon")));
      return false;
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] w-full items-center justify-center">
        <Ticket className="size-16 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <section className="animate-in fade-in-50 duration-300">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <HeaderLayout
          title={t("Coupons")}
          description={t(
            "Customer discount code management and mobile application",
          )}
        />
        <DefaultButton
          data={{
            buttonText: t("Create a coupon"),
            onClick: handleOpenCreateDialog,
            icon: (
              <Plus className="size-4.5 transition-transform duration-200 group-hover:rotate-90" />
            ),
            className:
              "bg-primary text-white hover:bg-primary cursor-pointer transition-all duration-200 hover:shadow-xs active:scale-[0.98] group",
          }}
        />
      </div>

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <OverviewCard
          data={{
            title: t("Active Coupons"),
            value: stats.active,
            badgeColor: "bg-[#DCFCE7]",
            iconColor: "text-[#16A34A]",
            icon: <CircleCheckBig className="size-5" />,
          }}
        />
        <OverviewCard
          data={{
            title: t("Usage times"),
            value: stats.usageTimes,
            badgeColor: "bg-[#DBEAFE]",
            iconColor: "text-[#2563EB]",
            icon: <CheckCheck className="size-5" />,
          }}
        />
        <OverviewCard
          data={{
            title: t("Total No. of Coupons"),
            value: stats.total,
            badgeColor: "bg-[#FE9A001A]",
            iconColor: "text-[#C7861E]",
            icon: <Ticket className="size-5" />,
          }}
        />
        <OverviewCard
          data={{
            title: t("Inactive Coupons"),
            value: stats.inactive,
            badgeColor: "bg-[#FFF0F0]",
            iconColor: "text-[#C90000]",
            icon: <CircleX className="size-5" />,
          }}
        />
      </div>

      {isCategoryMenuOpen && (
        <div className="pointer-events-none fixed inset-0 z-60 bg-black/50" />
      )}

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <SearchInputField
          value={search}
          onChange={setSearch}
          placeholder={t("Search coupon codes...")}
          className="flex-1"
        />
        <DropdownSelect
          options={CATEGORY_OPTIONS.map((o) => ({ ...o, label: t(o.label) }))}
          selected={category}
          onSelect={setCategory}
          onOpenChange={setIsCategoryMenuOpen}
          align="end"
          className="sm:w-52"
        />
      </div>

      <CouponsTable
        coupons={filtered}
        onStatusChange={handleStatusChange}
        onEdit={handleEditCoupon}
        onDelete={handleDeleteCoupon}
      />

      <CreateCouponDialog
        isOpen={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        onSaveCoupon={handleSaveCoupon}
        editingCoupon={editingCoupon}
      />
    </section>
  );
};

export default CouponsPage;
