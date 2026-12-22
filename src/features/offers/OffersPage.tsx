import { useEffect, useRef, useState } from "react";
import { Plus, Tag } from "lucide-react";
import WhatsAppIcon from "@/assets/icons/whatsapp.svg";
import OffersOverView from "./components/OffersOverView";
import CreateOfferDialog from "./components/CreateOfferDialog";
import DefaultButton from "@/shared/components/DefaultButton";
import HeaderLayout from "@/layouts/HeaderLayout";
import WhatsAppBroadcastDialog from "./components/WhatsAppBroadcastDialog";
import TabItem from "@/shared/components/TabItem";
import { useTranslation } from "@/shared/i18n/useTranslation";
import { useOffers } from "./hooks/useOffers";
import PromotionsOverview from "./components/PromotionsOverview";
import CashierDiscountsSection from "./components/CashierDiscountsSection";
import CreateComboDialog from "./components/CreateComboDialog";
import ComboCard from "./components/ComboCard";
import type { ComboDeal, ComboWriteRequest, Offer } from "./types";
import type { Product } from "@/features/products/types";
import { getAllProducts } from "@/features/products/api/productsApi";
import { mapProducts } from "@/features/products/utils/productMappers";
import { comboApi } from "./api/comboApi";
import { showSuccessToast, showErrorToast } from "@/shared/utils/toast";

type OfferFilterTab = "offers" | "banners" | "combos";

const OffersPage = () => {
  const { t } = useTranslation();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isBroadcastDialogOpen, setIsBroadcastDialogOpen] = useState(false);
  const [editingOffer, setEditingOffer] = useState<Offer | undefined>();
  const [isComboDialogOpen, setIsComboDialogOpen] = useState(false);
  const [editingCombo, setEditingCombo] = useState<ComboDeal | undefined>();
  const [combos, setCombos] = useState<ComboDeal[]>([]);
  const [combosLoaded, setCombosLoaded] = useState(false);
  const [comboProducts, setComboProducts] = useState<Product[]>([]);
  const [isLoadingComboProducts, setIsLoadingComboProducts] = useState(false);
  const [comboProductSearch, setComboProductSearch] = useState("");
  const [broadcastOffer, setBroadcastOffer] = useState<Offer | undefined>();
  const [filterTab, setFilterTab] = useState<OfferFilterTab>("offers");

  const {
    offers,
    loading,
    getOffersList,
    createNewOffer,
    updateOfferInfo,
    deleteOfferInfo,
    toggleOffer,
  } = useOffers();

  const [offersLoaded, setOffersLoaded] = useState(false);
  const offersStarted = useRef(loading.fetch);

  useEffect(() => {
    if (loading.fetch) {
      offersStarted.current = true;
    } else if (offersStarted.current) {
      setOffersLoaded(true);
    }
  }, [loading.fetch]);

  useEffect(() => {
    getOffersList();
  }, [getOffersList]);

  // Combo Deals had zero backend — the whole feature lived in this one
  // useState, vanishing on every page refresh. Fetch the real saved list
  // once on mount now that /offers/combos actually exists.
  useEffect(() => {
    comboApi
      .getCombos()
      .then((res) => setCombos(res.combos))
      .catch(() => showErrorToast(t("Failed to load combo deals")))
      .finally(() => setCombosLoaded(true));
  }, [t]);

  useEffect(() => {
    if (!combosLoaded || (!isComboDialogOpen && combos.length === 0)) return;

    let cancelled = false;
    setIsLoadingComboProducts(true);
    const timer = setTimeout(() => {
      getAllProducts({
        productKind: "menu",
        limit: 100,
        search: isComboDialogOpen ? comboProductSearch.trim() || undefined : undefined,
      })
        .then((res) => {
          if (!cancelled) setComboProducts(mapProducts(res.products));
        })
        .catch(() => {
          if (!cancelled) {
            setComboProducts([]);
            showErrorToast(t("Failed to load products"));
          }
        })
        .finally(() => {
          if (!cancelled) setIsLoadingComboProducts(false);
        });
    }, isComboDialogOpen ? 300 : 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [comboProductSearch, combos.length, combosLoaded, isComboDialogOpen, t]);

  const handleOpenCreateDialog = () => {
    setEditingOffer(undefined);
    setIsDialogOpen(true);
  };

  const handleOpenCreateComboDialog = () => {
    setEditingCombo(undefined);
    setComboProductSearch("");
    setIsComboDialogOpen(true);
  };

  const handleSaveCombo = async (combo: ComboWriteRequest) => {
    try {
      if (editingCombo) {
        const res = await comboApi.updateCombo(editingCombo.id, combo);
        setCombos((current) =>
          current.map((existing) => (existing.id === res.combo.id ? res.combo : existing)),
        );
        showSuccessToast(t("Combo updated"));
      } else {
        const res = await comboApi.createCombo(combo);
        setCombos((current) => [res.combo, ...current]);
        showSuccessToast(t("Combo created"));
      }
      setFilterTab("combos");
      setIsComboDialogOpen(false);
      setEditingCombo(undefined);
    } catch (err: any) {
      showErrorToast(err?.response?.data?.message || t("Failed to save combo"));
    }
  };

  const handleEditOffer = (offer: Offer) => {
    setEditingOffer(offer);
    setIsDialogOpen(true);
  };

  const handleBroadcast = (offer: Offer) => {
    setBroadcastOffer(offer);
    setIsBroadcastDialogOpen(true);
  };

  const handleOpenGlobalBroadcast = () => {
    setBroadcastOffer(undefined);
    setIsBroadcastDialogOpen(true);
  };

  const handleDeleteOffer = (offerId: string | number) => {
    deleteOfferInfo(String(offerId));
  };

  const handleStatusChange = (offerId: string | number, _newStatus: boolean) => {
    toggleOffer(String(offerId));
  };

  const handleSaveOffer = (newOffer: Offer, imageFile?: File) => {
    const isBanner = Boolean(newOffer.isBanner);
    const now = new Date();
    const oneYearLater = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);

    const startDate = isBanner
      ? now.toISOString().slice(0, 10)
      : newOffer.startDate?.slice(0, 10) || now.toISOString().slice(0, 10);
    const endDate = isBanner
      ? oneYearLater.toISOString().slice(0, 10)
      : newOffer.endDate?.slice(0, 10) || oneYearLater.toISOString().slice(0, 10);
    const status: "active" | "inactive" = newOffer.offerStatus
      ? "active"
      : "inactive";

    const buildPayload = (withImage: boolean) => ({
      name: newOffer.offerTitle,
      description: newOffer.offerDescription,
      discountType: isBanner ? "percentage" : newOffer.discountType,
      discountValue: isBanner ? 0 : newOffer.offerPercentage,
      startDate,
      endDate,
      status,
      productIds: isBanner && newOffer.productId
        ? [newOffer.productId]
        : newOffer.productIds ?? [],
      offerType: newOffer.offerType || "standard",
      ...(withImage
        ? {}
        : {
            image: newOffer.offerImage?.startsWith("blob:")
              ? undefined
              : newOffer.offerImage,
          }),
      code: isBanner ? "" : newOffer.code || "",
      usageLimit: isBanner ? 0 : newOffer.usageLimit ?? 0,
      minOrderAmount: isBanner ? 0 : newOffer.minOrderAmount ?? 0,
      isBanner,
      ...(isBanner && newOffer.releaseDate
        ? { releaseDate: newOffer.releaseDate.slice(0, 10) }
        : {}),
    });

    if (imageFile) {
      const fd = new FormData();
      const plain = buildPayload(true);
      Object.entries(plain).forEach(([k, v]) => {
        if (v === undefined) return;
        // FormData can't carry a real array — JSON-stringify it, matching
        // offerController.parseFormJsonFields on the backend, which parses
        // it back.
        if (Array.isArray(v)) {
          fd.append(k, JSON.stringify(v));
          return;
        }
        fd.append(k, String(v));
      });
      fd.append("bannerImage", imageFile);
      if (editingOffer) {
        updateOfferInfo(String(editingOffer.id), fd);
      } else {
        createNewOffer(fd);
      }
    } else {
      const payload = buildPayload(false);
      if (editingOffer) {
        updateOfferInfo(String(editingOffer.id), payload);
      } else {
        createNewOffer(payload);
      }
    }
    setIsDialogOpen(false);
    setEditingOffer(undefined);
  };

  const offersCount = offers.filter((o) => !o.isBanner).length;
  const bannersCount = offers.filter((o) => o.isBanner).length;
  const combosCount = combos.length;
  const filteredOffers = offers.filter((o) => {
    if (filterTab === "banners") return Boolean(o.isBanner);
    return !o.isBanner;
  });

  const isLoading = !offersLoaded;

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] w-full items-center justify-center">
        <Tag className="size-16 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <section className="animate-in fade-in-50 duration-300">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <HeaderLayout
          title={t("Promotional Offers")}
          description={t("Create and manage discounts for your products")}
        />
        <div className="flex flex-wrap gap-4">
          <DefaultButton
            data={{
              buttonText: t("WhatsApp Broadcast"),
              onClick: handleOpenGlobalBroadcast,
              icon: <img src={WhatsAppIcon} alt="" className="size-4.5 transition-transform duration-200 group-hover/wa:scale-110" />,
              className:
                "group/wa bg-[#E2F4ED] text-[#059B5A] border border-[#059B5A] hover:bg-[#d0eddf] hover:shadow-xs active:scale-[0.98] transition-all duration-200",
            }}
          />
          <DefaultButton
            data={{
              buttonText: t("Create Combo"),
              onClick: handleOpenCreateComboDialog,
              icon: <Plus className="size-4.5" />,
              className:
                "bg-[#F5F0EA] text-[#8F6900] hover:bg-[#ede7dd] active:scale-[0.98] transition-all duration-200",
            }}
          />
          <DefaultButton
            data={{
              buttonText: t("Create Offer"),
              onClick: handleOpenCreateDialog,
              icon: <Plus className="size-4.5 transition-transform duration-200 group-hover/create:rotate-90" />,
              className: "group/create hover:shadow-xs active:scale-[0.98] transition-all duration-200",
            }}
          />
        </div>
      </div>

      <PromotionsOverview offers={offers} />

      <CashierDiscountsSection />

      <div className="mb-6 grid grid-cols-3 gap-1.5 border-b border-[#E5E5E5]">
        <TabItem
          value="offers"
          label={t("Offers")}
          count={offersCount}
          isActive={filterTab === "offers"}
          onClick={(v) => setFilterTab(v as OfferFilterTab)}
        />
        <TabItem
          value="banners"
          label={t("Banners")}
          count={bannersCount}
          isActive={filterTab === "banners"}
          onClick={(v) => setFilterTab(v as OfferFilterTab)}
        />
        <TabItem
          value="combos"
          label={t("Combos")}
          count={combosCount}
          isActive={filterTab === "combos"}
          onClick={(v) => setFilterTab(v as OfferFilterTab)}
        />
      </div>

      {filterTab === "combos" ? (
        combos.length === 0 ? (
          <div className="flex w-full flex-col items-center justify-center rounded-[16px] border border-[#E5E5E5] bg-white py-16 text-center shadow-xs">
            <p className="text-[16px] font-semibold text-[#333333]">
              {t("No combo deals yet")}
            </p>
            <p className="mt-1 text-[13px] text-[#8B8B8B]">
              {t("Create a combo to bundle products into one deal")}
            </p>
          </div>
        ) : (
          <div className="grid w-full grid-cols-1 gap-[22px] sm:grid-cols-2 lg:grid-cols-3">
            {combos.map((combo) => (
              <ComboCard
                key={combo.id}
                combo={combo}
                products={comboProducts}
                onEdit={(comboToEdit) => {
                  setEditingCombo(comboToEdit);
                  setComboProductSearch("");
                  setIsComboDialogOpen(true);
                }}
                onDelete={async (comboId) => {
                  try {
                    await comboApi.deleteCombo(comboId);
                    setCombos((current) => current.filter((entry) => entry.id !== comboId));
                    showSuccessToast(t("Combo deleted"));
                  } catch (err: any) {
                    showErrorToast(err?.response?.data?.message || t("Failed to delete combo"));
                  }
                }}
                onStatusChange={async (comboId) => {
                  try {
                    const res = await comboApi.toggleComboStatus(comboId);
                    setCombos((current) =>
                      current.map((entry) => (entry.id === comboId ? res.combo : entry)),
                    );
                  } catch (err: any) {
                    showErrorToast(err?.response?.data?.message || t("Failed to update combo status"));
                  }
                }}
              />
            ))}
          </div>
        )
      ) : (
        <OffersOverView
          offers={filteredOffers}
          onStatusChange={handleStatusChange}
          onEdit={handleEditOffer}
          onDelete={handleDeleteOffer}
          onBroadcast={handleBroadcast}
        />
      )}

      <CreateOfferDialog
        isOpen={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        onSaveOffer={handleSaveOffer}
        editingOffer={editingOffer}
        initialTab={filterTab === "banners" ? "banner" : "offer"}
      />

      <WhatsAppBroadcastDialog
        isOpen={isBroadcastDialogOpen}
        onOpenChange={setIsBroadcastDialogOpen}
        offer={broadcastOffer}
      />

      <CreateComboDialog
        isOpen={isComboDialogOpen}
        onOpenChange={(open) => {
          setIsComboDialogOpen(open);
          if (!open) {
            setEditingCombo(undefined);
            setComboProductSearch("");
          }
        }}
        products={comboProducts}
        isLoadingProducts={isLoadingComboProducts}
        onProductSearchChange={setComboProductSearch}
        onSave={handleSaveCombo}
        editingCombo={editingCombo}
      />
    </section>
  );
};

export default OffersPage;
