import { useMemo, useState } from "react";
import { CalendarDays, Package, SquarePen, Trash2, Users } from "lucide-react";
import type { Product } from "@/features/products/types";
import { Switch } from "@/shared/components/ui/switch";
import DeleteDialog from "@/shared/components/DeleteDialog";
import type { ComboDeal } from "../types";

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
    (count, item) =>
      count + (item.kind === "fixed" ? item.quantity : 1),
    0,
  );
  const previewProducts = combo.items.flatMap((item) =>
    item.kind === "fixed"
      ? [productsById.get(item.productId)].filter(
          (product): product is Product => Boolean(product),
        )
      : item.options
          .map((option) => productsById.get(option.productId))
          .filter((product): product is Product => Boolean(product)),
  );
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
        <div className="relative flex h-[130px] shrink-0 items-center justify-center overflow-hidden bg-gradient-to-br from-[#F5F0EA] to-[#725400]">
          <div className="flex items-center justify-center">
            {previewProducts.slice(0, 3).map((product, index) => (
              <div
                key={`${product.id}-${index}`}
                className={`-ml-3 flex size-[76px] items-center justify-center overflow-hidden rounded-[14px] border-[3px] border-white bg-[#F5F0EB] shadow-md first:ml-0 ${
                  index % 2 === 0 ? "rotate-[-5deg]" : "rotate-[5deg]"
                }`}
              >
                {product.imageUrl ? (
                  <img
                    src={product.imageUrl}
                    alt=""
                    className="size-full object-cover"
                  />
                ) : (
                  <Package className="size-7 text-[#8F6900]" />
                )}
              </div>
            ))}
            {previewProducts.length === 0 && (
              <Package className="size-10 text-white/80" />
            )}
            {previewProducts.length > 1 && (
              <span className="relative -ml-3 flex size-7 items-center justify-center rounded-full border-2 border-white bg-[#6B5945] text-[15px] font-bold text-white">
                +
              </span>
            )}
          </div>
          <span className="absolute left-3 top-3 rounded-full border border-[#059B5A] bg-[#E2F4ED] px-2.5 py-1 text-[10px] font-semibold text-[#059B5A]">
            {combo.isActive ? "Active" : "Inactive"}
          </span>
          <span className="absolute right-3 top-3 rounded-full border border-[#8B8B8B] bg-white/80 px-2.5 py-1 text-[10px] font-semibold text-[#333333]">
            {combo.type}
          </span>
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

            <div className="mt-3 flex items-center gap-2 rounded-[9px] border border-[#E5E5E5] bg-[#FAFAF7] p-2 text-[11px] text-[#28293D]">
              <CalendarDays className="size-4 shrink-0 text-black" />
              <span>Always available</span>
            </div>
            <p className="mt-2 truncate rounded-[8px] border border-[#E5E5E5] bg-[#FAFAF7] p-2 text-[10px] text-[#8B8B8B]">
              {itemSummary || "No products added"}
            </p>

            <div className="mt-3 flex items-center justify-between text-[10px] font-semibold">
              <span className="flex items-center gap-1 text-[#333333]">
                <Package className="size-3.5" />
                Items: <span className="text-[#8F6900]">{itemCount}</span>
              </span>
              <span className="flex items-center gap-1 text-[#333333]">
                <Users className="size-3.5" />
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
