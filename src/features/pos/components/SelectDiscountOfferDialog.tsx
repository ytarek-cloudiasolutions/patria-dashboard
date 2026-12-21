import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/shared/components/ui/dialog";
import { Button } from "@/shared/components/ui/button";
import { useTranslation } from "@/shared/i18n/useTranslation";
import cashierDiscountsApi from "@/features/offers/api/cashierDiscountsApi";
import { formatEgp } from "../utils";

export interface DiscountOfferItem {
  id: string;
  name: string;
  discountType: "percentage" | "fixed";
  value: number;
  requiresApproval: boolean;
  requestedByName?: string;
  requestedByRole?: string;
}

interface SelectDiscountOfferDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectOffer: (offer: DiscountOfferItem) => void;
}

const SelectDiscountOfferDialog = ({
  open,
  onOpenChange,
  onSelectOffer,
}: SelectDiscountOfferDialogProps) => {
  const { t } = useTranslation();
  const [offers, setOffers] = useState<DiscountOfferItem[]>([]);
  const [selectedOfferId, setSelectedOfferId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (!open) return;
    setSelectedOfferId(null);
    setOffers([]);
    setLoadError(false);
    setLoading(true);

    let active = true;
    cashierDiscountsApi
      .getCashierDiscounts()
      .then((data) => {
        const activeOffers = data.filter((discount) => discount.isActive);
        const mappedOffers = activeOffers.map((discount) => {
          const id = discount._id || discount.id;
          if (!id || !discount.name) {
            throw new Error("Cashier discount response contained an invalid offer");
          }
          return {
            id,
            name: discount.name,
            discountType: discount.discountType || "percentage",
            value: discount.value,
            requiresApproval: Boolean(discount.requiresApproval),
          };
        });
        if (active) setOffers(mappedOffers);
      })
      .catch(() => {
        if (active) {
          setOffers([]);
          setLoadError(true);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, retryKey]);

  const selectedOffer = offers.find((o) => o.id === selectedOfferId);

  const handleConfirmSelect = () => {
    if (!selectedOffer) return;
    onSelectOffer(selectedOffer);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="w-[696px] max-w-[calc(100%-2rem)] gap-6 rounded-[12px] border border-[#CACBD4] bg-white p-6 shadow-xl sm:max-w-[696px]">
        <DialogHeader className="p-0">
          <DialogTitle className="text-[24px] font-semibold tracking-[0.48px] text-black">
            {t("Choose a discount offer")}
          </DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          {loading ? (
            <p className="py-8 text-center text-[14px] text-[#8B8B8B]">
              {t("Loading...")}
            </p>
          ) : loadError ? (
            <div className="py-8 text-center">
              <p className="mb-3 text-[14px] text-[#C90000]">
                {t("Failed to load discounts")}
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRetryKey((key) => key + 1)}
              >
                {t("Retry")}
              </Button>
            </div>
          ) : offers.length === 0 ? (
            <p className="py-8 text-center text-[14px] text-[#8B8B8B]">
              {t("No discounts available")}
            </p>
          ) : offers.map((offer) => {
            const isSelected = offer.id === selectedOfferId;
            return (
              <div
                key={offer.id}
                onClick={() => setSelectedOfferId(offer.id)}
                className={`w-full min-h-[50px] p-3 rounded-[12px] flex items-center justify-between gap-3 cursor-pointer transition-all duration-200 select-none active:scale-[0.99] ${
                  isSelected
                    ? "bg-[#F8F8F8] border-[1.25px] border-[#8F6900] shadow-xs"
                    : "bg-white border border-[#E5E5E5] hover:border-[#8F6900]/50 hover:bg-[#FAFAF7]"
                }`}
              >
                <div className="flex items-center gap-2 text-[16px] text-black">
                  <span className="font-semibold">
                    {offer.discountType === "fixed"
                      ? formatEgp(offer.value)
                      : `${offer.value}%`}
                  </span>
                  <span>-</span>
                  <span className="font-normal">{offer.name}</span>
                </div>

                {offer.requiresApproval ? (
                  <span className="px-3 py-1 bg-[#FE9A00]/10 border border-[#C7861E] rounded-full text-[13px] font-semibold text-[#C7861E] tracking-[0.26px] whitespace-nowrap transition-transform duration-150 hover:scale-105">
                    {t("Requires approval")}
                  </span>
                ) : (
                  <span className="px-3 py-1 bg-[#E2F4ED] border border-[#059B5A] rounded-full text-[13px] font-semibold text-[#059B5A] tracking-[0.26px] whitespace-nowrap transition-transform duration-150 hover:scale-105">
                    {t("Direct")}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        <div className="w-full border-t border-[#CACBD4] pt-4">
          <div className="flex items-center justify-end gap-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="h-[56px] px-[30px] rounded-[5px] border border-[#8F6900] text-[#8F6900] font-semibold text-[16px] active:scale-[0.98] transition-all duration-150 cursor-pointer"
            >
              {t("Cancel")}
            </Button>
            <Button
              type="button"
              disabled={loading || loadError || !selectedOfferId}
              onClick={handleConfirmSelect}
              className="h-[56px] px-[30px] rounded-[5px] bg-[#8F6900] text-white font-semibold text-[16px] active:scale-[0.98] transition-all duration-150 cursor-pointer disabled:opacity-50"
            >
              {t("Select Offer")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default SelectDiscountOfferDialog;
