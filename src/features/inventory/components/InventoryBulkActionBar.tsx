import { useState } from "react";
import { Check, Loader2, Save } from "lucide-react";
import { useTranslation } from "@/shared/i18n/useTranslation";
import { cn } from "@/lib/utils";
import DropdownSelect from "@/shared/components/DropdownSelect";
import { showErrorToast } from "@/shared/utils/toast";

export type BulkQuantityMode = "set" | "add";

export interface WarehouseOption {
  value: string;
  label: string;
}

interface InventoryBulkActionBarProps {
  selectedCount: number;
  warehouses: WarehouseOption[];
  selectedWarehouse: string;
  onSelectWarehouse: (warehouseId: string) => void;
  onApply: (params: {
    mode: BulkQuantityMode;
    quantity: number | null;
    isInfinite: boolean;
    warehouseId: string;
  }) => void;
  isLoading?: boolean;
  warehouseDisabled?: boolean;
  onWarehouseOpenChange?: (open: boolean) => void;
  className?: string;
}

const InventoryBulkActionBar = ({
  selectedCount,
  warehouses,
  selectedWarehouse,
  onSelectWarehouse,
  onApply,
  isLoading = false,
  warehouseDisabled = false,
  onWarehouseOpenChange,
  className,
}: InventoryBulkActionBarProps) => {
  const { t } = useTranslation();
  const [mode, setMode] = useState<BulkQuantityMode>("set");
  const [qtyInput, setQtyInput] = useState<string>("");
  const [isInfinite, setIsInfinite] = useState<boolean>(false);

  const numericQty = qtyInput.trim() !== "" ? Number(qtyInput) : null;
  const hasValidQty = numericQty !== null && !isNaN(numericQty) && numericQty >= 0;

  // Active button state determines label, type, and styling
  const isButtonActive = isInfinite || hasValidQty;

  let buttonText = t("Stock + Opening Balance");
  if (isInfinite) {
    buttonText = t("Stock + Opening Balance");
  } else if (hasValidQty) {
    buttonText = t("Stock + Opening Balance");
  }

  const handleToggleInfinite = () => {
    setIsInfinite((prev) => {
      const next = !prev;
      if (next) setQtyInput("");
      return next;
    });
  };

  const handleActionClick = () => {
    if (!isButtonActive || isLoading) return;
    if (!selectedWarehouse) {
      showErrorToast(t("Please select a warehouse first"));
      return;
    }
    onApply({
      mode,
      quantity: isInfinite ? null : (numericQty ?? 0),
      isInfinite,
      warehouseId: selectedWarehouse,
    });
  };

  return (
    <div
      className={cn(
        "w-full max-w-[1142px] px-3 py-4 bg-[#F5F0EA] rounded-[12px] border border-[#8F6900] flex flex-nowrap items-center justify-between gap-3 select-none transition-all overflow-x-auto",
        className
      )}
    >
        {/* 1. Item selected counter */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="size-5 rounded-full bg-[#8F6900] text-white text-[10px] font-bold tracking-[0.20px] flex items-center justify-center shrink-0">
            {selectedCount}
          </div>
          <span className="whitespace-nowrap text-[12px] font-semibold text-[#8F6900] leading-6">
            {selectedCount === 1 ? t("Item selected") : t("Items selected")}
          </span>
        </div>

        {/* 2. Warehouse selector dropdown */}
        <div className="w-[214px] shrink-0">
          <DropdownSelect
            options={warehouses}
            selected={selectedWarehouse}
            onOpenChange={onWarehouseOpenChange}
            onSelect={(val) => {
              if (!warehouseDisabled) onSelectWarehouse(val);
            }}
            disabled={warehouseDisabled}
            placeholder={t("Select Warehouse")}
            align="start"
            className="h-12 w-full border-[#E5E5E5] rounded-[12px]"
          />
        </div>

        {/* 3. Mode Toggle (Set Qty vs Add to Qty) */}
        <div className="h-12 px-1.5 py-1 bg-white rounded-[12px] flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setMode("set")}
            className={cn(
              "h-10 px-3 rounded-[5px] text-[12px] whitespace-nowrap font-semibold transition-all duration-150 cursor-pointer active:scale-95",
              mode === "set"
                ? "bg-[#8F6900] text-white shadow-sm"
                : "bg-transparent text-black hover:bg-neutral-100"
            )}
          >
            {t("Set Qty")}
          </button>
          <button
            type="button"
            onClick={() => setMode("add")}
            className={cn(
              "h-10 px-3 rounded-[5px] text-[12px] whitespace-nowrap font-semibold transition-all duration-150 cursor-pointer active:scale-95",
              mode === "add"
                ? "bg-[#8F6900] text-white shadow-sm"
                : "bg-transparent text-black hover:bg-neutral-100"
            )}
          >
            {t("Add to Qty")}
          </button>
        </div>

        {/* 4. Qty per item input */}
        <div className="w-[107px] shrink-0">
          <div
            className={cn(
              "h-12 px-2 py-2 rounded-[12px] border transition-colors flex items-center justify-center",
              isInfinite
                ? "bg-[#E5E5E5] border-[#CACBD4] cursor-not-allowed"
                : "bg-white border-[#E5E5E5] hover:border-[#8F6900] focus-within:border-[#8F6900]"
            )}
          >
            <input
              type="number"
              min="0"
              disabled={isInfinite}
              placeholder={t("Qty per item")}
              value={isInfinite ? "" : qtyInput}
              onChange={(e) => setQtyInput(e.target.value)}
              className={cn(
                "w-full text-center bg-transparent outline-none text-[14px] font-semibold transition-colors",
                isInfinite
                  ? "text-[#8B8B8B] cursor-not-allowed placeholder:text-[#8B8B8B]"
                  : "text-black placeholder:text-[#8B8B8B] placeholder:text-[12px] placeholder:font-normal"
              )}
            />
          </div>
        </div>

        {/* 5. Set as infinite qty checkbox */}
        <div
          onClick={handleToggleInfinite}
          className="flex items-center gap-2 cursor-pointer shrink-0 select-none py-1 group/inf"
        >
          <div
            className={cn(
              "size-5 rounded-[6px] transition-all duration-150 flex items-center justify-center shrink-0 active:scale-90 group-hover/inf:border-[#725400]",
              isInfinite
                ? "bg-[#8F6900] border border-[#8F6900] text-white ring-2 ring-[#8F6900]/20"
                : "bg-white border border-[#8F6900]"
            )}
          >
            {isInfinite && <Check className="size-3.5 stroke-[3] text-white" />}
          </div>
          <span className="whitespace-nowrap text-[14px] sm:text-[15px] font-medium text-[#333333] transition-colors group-hover/inf:text-[#8F6900]">
            {t("Set as infinite qty")}
          </span>
        </div>

      {/* 6. Action button */}
      <button
        type="button"
        disabled={!isButtonActive || isLoading}
        onClick={handleActionClick}
        className={cn(
          "group h-12 self-start px-4 py-3 rounded-[5px] flex items-center justify-center gap-2.5 transition-all duration-200 shrink-0 font-semibold text-[14px] sm:text-[15px]",
          isButtonActive && !isLoading
            ? "bg-[#8F6900] text-white hover:bg-[#725400] cursor-pointer shadow-sm hover:shadow-xs active:scale-[0.98]"
            : "bg-[#DCDCDC] text-[#8B8B8B] cursor-not-allowed pointer-events-none"
        )}
      >
        {isLoading ? (
          <Loader2 className="size-4.5 animate-spin text-[#8B8B8B]" />
        ) : (
          <Save
            className={cn(
              "size-4.5 shrink-0 transition-transform duration-200",
              isButtonActive ? "text-white group-hover:scale-110" : "text-[#8B8B8B]"
            )}
          />
        )}
        <span>{buttonText}</span>
      </button>
    </div>
  );
};

export default InventoryBulkActionBar;
