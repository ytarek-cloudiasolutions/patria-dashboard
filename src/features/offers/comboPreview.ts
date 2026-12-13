import type { Product } from "@/features/products/types";
import type { ComboItem } from "./types";

export interface ComboPreviewProduct {
  product: Product;
  isCustomizable: boolean;
}

const MAX_PREVIEW_PRODUCTS = 3;

export const getComboPreviewProducts = (
  items: ComboItem[],
  productsById: ReadonlyMap<string, Product>,
): ComboPreviewProduct[] => {
  const previewProducts: ComboPreviewProduct[] = [];

  for (const item of items) {
    const productIds =
      item.kind === "fixed"
        ? [item.productId]
        : item.options.map((option) => option.productId);

    for (const productId of productIds) {
      const product = productsById.get(productId);
      if (!product) continue;

      const quantity =
        item.kind === "fixed" ? item.quantity : 1;
      const remainingSlots = MAX_PREVIEW_PRODUCTS - previewProducts.length;
      for (let index = 0; index < Math.min(quantity, remainingSlots); index += 1) {
        previewProducts.push({
          product,
          isCustomizable: item.kind === "choice",
        });
      }

      if (previewProducts.length === MAX_PREVIEW_PRODUCTS) break;
    }

    if (previewProducts.length === MAX_PREVIEW_PRODUCTS) break;
  }

  return previewProducts;
};
