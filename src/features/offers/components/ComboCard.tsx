import { Fragment, useMemo, useState } from "react";
import {
  Box,
  CalendarDays,
  Package,
  SquarePen,
  Tag,
  Trash2,
  Users,
} from "lucide-react";
import type { Product } from "@/features/products/types";
import { Switch } from "@/shared/components/ui/switch";
import DeleteDialog from "@/shared/components/DeleteDialog";
import { getComboPreviewProducts } from "../comboPreview";
import type { ComboDeal } from "../types";
import { ComboThemeArtwork, ComboTypeBadge } from "./ComboThemeArtwork";

interface ComboCardProps {
  combo: ComboDeal;
  products: Product[];
  onEdit: (combo: ComboDeal) => void;
  onDelete: (comboId: string) => void;
  onStatusChange: (comboId: string, isActive: boolean) => void;
}

const ComboCard = ({
  combo,
  products,
  onEdit,
  onDelete,
  onStatusChange,
}: ComboCardProps) => {
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const productsById = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products],
  );
  const itemCount = combo.items.reduce(
    (count, item) => count + (item.quantity ?? 1),
    0,
  );
  const previewProducts = getComboPreviewProducts(combo.items, productsById);
  const itemSummary = combo.items
    .map((item) =>
      item.kind === "fixed"
        ? productsById.get(item.productId)?.name
        : `${item.title || "Choose one"} (pick one)`,
    )
    .filter(Boolean)
    .join(" + ");

  return (
    <>
      <article className="flex min-h-[370px] flex-col overflow-hidden rounded-[16px] border border-[#8B8B8B] bg-white shadow-sm">
        <div className="relative flex h-[160px] shrink-0 items-center justify-center overflow-hidden">
          <ComboThemeArtwork type={combo.type} />
          <div className="relative z-10 flex translate-y-2 items-center justify-center">
            {previewProducts.map((entry, index) => (
              <Fragment key={`${entry.product.id}-${index}`}>
                <div
                  className={`relative z-10 flex size-[76px] shrink-0 items-center justify-center overflow-visible rounded-[14px] border-[3px] border-white bg-[#F5F0EB] shadow-md ${
                    index > 0 ? "-ml-3" : ""
                  } ${index % 2 === 0 ? "rotate-[-5deg]" : "rotate-[5deg]"}`}
                >
                  {entry.product.imageUrl ? (
                    <img
                      src={entry.product.imageUrl}
                      alt=""
                      className="size-full rounded-[11px] object-cover"
                    />
                  ) : (
                    <Package className="size-7 text-[#8F6900]" />
                  )}
                </div>
                {index < previewProducts.length - 1 && (
                  <span className="relative z-20 -ml-3 flex size-7 shrink-0 items-center justify-center rounded-full border-2 border-white bg-[#6B5945] text-[15px] font-bold text-white">
                    +
                  </span>
                )}
              </Fragment>
            ))}
            {previewProducts.length === 0 && (
              <Package className="size-10 text-white/80" />
            )}
          </div>
          <span
            className={`absolute left-3 top-3 z-30 inline-flex items-center justify-center gap-1 rounded-[30px] px-3 py-1 text-[13px] font-semibold tracking-[0.26px] outline-1 outline-offset-[-1px] ${
              combo.isActive
                ? "bg-[#E2F4ED] text-[#059B5A] outline-[#059B5A]"
                : "bg-[#DCDCDC] text-[#23252A] outline-[#8B8B8B]"
            }`}
          >
            {combo.isActive ? "Active" : "Inactive"}
          </span>
          <ComboTypeBadge
            type={combo.type}
            className="absolute right-3 top-3 z-30"
          />
        </div>

        <div className="flex flex-1 flex-col justify-between gap-3 p-4">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="truncate text-[16px] font-bold text-[#333333]">
                  {combo.name}
                </h3>
                <p className="mt-1 line-clamp-2 min-h-8 text-[11px] text-[#8B8B8B]">
                  {combo.description}
                </p>
              </div>
              <div className="shrink-0 text-right">
                {combo.originalPrice !== undefined &&
                  combo.originalPrice > combo.price && (
                    <p className="text-[9px] font-bold text-[#8C8C8C] line-through">
                      EGP {combo.originalPrice.toFixed(2)}
                    </p>
                  )}
                <p className="rounded-[5px] bg-[#F5F0EA] px-2 py-1 text-[11px] font-bold text-[#333333]">
                  EGP {combo.price.toFixed(2)}
                </p>
              </div>
            </div>

            <div className="mt-3 flex h-[56px] items-center gap-2 rounded-[9px] border border-[#E5E5E5] bg-[#FAFAF7] p-2 text-[#28293D]">
              <CalendarDays className="size-6 shrink-0 text-black" />
              <div className="flex flex-col gap-0.5">
                <span className="text-[11px]">Valid Period</span>
                <span className="text-[13px] font-semibold">
                  Always available
                </span>
              </div>
            </div>
            <p className="mt-2 truncate rounded-[8px] border border-[#E5E5E5] bg-[#FAFAF7] p-2 text-[10px] text-[#8B8B8B]">
              {itemSummary || "No products added"}
            </p>

            <div className="mt-3 flex items-center justify-between text-[11px] font-semibold">
              <span className="flex items-center gap-1 text-[#333333]">
                <Tag className="size-4" />
                Type: <span className="text-[#8F6900]">{combo.type}</span>
              </span>
              <span className="flex items-center gap-1 text-[#333333]">
                <Box className="size-4" />
                Items: <span className="text-[#8F6900]">{itemCount}</span>
              </span>
              <span className="flex items-center gap-1 text-[#333333]">
                <Users className="size-4" />
                Orders: <span className="text-[#8F6900]">0</span>
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-[#CACBD4] pt-3">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-medium text-[#333333]">
                Active
              </span>
              <Switch
                checked={combo.isActive}
                onCheckedChange={(checked) =>
                  onStatusChange(combo.id, checked)
                }
                aria-label={`Set ${combo.name} ${combo.isActive ? "inactive" : "active"}`}
                className="data-[state=checked]:bg-[#8F6900] ring-[#624F1C1A]"
              />
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onEdit(combo)}
                aria-label={`Edit ${combo.name}`}
                className="text-[#333333] transition-transform active:scale-90"
              >
                <SquarePen className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsDeleteOpen(true)}
                aria-label={`Delete ${combo.name}`}
                className="text-[#C90000] transition-transform active:scale-90"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          </div>
        </div>
      </article>

      <DeleteDialog
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        data={{ item: combo.name, type: "combo" }}
        onConfirm={() => {
          onDelete(combo.id);
          setIsDeleteOpen(false);
        }}
      />
    </>
  );
};

export default ComboCard;
