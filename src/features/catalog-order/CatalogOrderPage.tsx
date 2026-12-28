import { useEffect, useMemo, useRef, useState } from "react";
import { List } from "lucide-react";
import HeaderLayout from "@/layouts/HeaderLayout";
import { useTranslation } from "@/shared/i18n/useTranslation";
import { showSuccessToast, showErrorToast } from "@/shared/utils/toast";
import { cn } from "@/lib/utils";
import { useCategories } from "@/features/categories/hooks/useCategories";
import { reorderCategories } from "@/features/categories/api/categoriesApi";
import { getProducts, reorderProducts } from "@/features/products/api/productsApi";
import { mapProduct } from "@/features/products/utils/productMappers";
import { ALL_CATEGORY_ID, CategoryOrderCard } from "./components/CategoryOrderCard";
import { ProductOrderCard } from "./components/ProductOrderCard";
import type { CategoryOrderItem, ProductOrderItem } from "./types";

const PRODUCT_PAGE_SIZE = 100;

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : null;

const isRawIngredientName = (name: string) => {
  const n = (name || "").toLowerCase().trim();
  return (
    n === "raw ingredients" ||
    n === "raw ingredient" ||
    n === "ingredients" ||
    n === "المكونات الخام"
  );
};

const fetchCatalogProducts = async (
  categoryId: string | undefined,
  categoryName: string | undefined,
  categories: CategoryOrderItem[],
): Promise<ProductOrderItem[]> => {
  const rawProducts: unknown[] = [];
  let page = 1;
  let totalPages = 1;

  do {
    const response = asRecord(
      await getProducts({
        category: categoryId,
        page,
        limit: PRODUCT_PAGE_SIZE,
        productKind: "menu",
      }),
    );
    if (!response) {
      throw new Error("Products response was not an object");
    }

    const nestedData = asRecord(response.data);
    const products = response.products ?? nestedData?.products ?? response.data;
    if (!Array.isArray(products)) {
      throw new Error("Products response did not contain a product list");
    }
    rawProducts.push(...products);

    const pagination = asRecord(response.pagination) ?? asRecord(nestedData?.pagination);
    const rawPages =
      pagination?.pages ??
      pagination?.totalPages ??
      response.pages ??
      response.totalPages ??
      nestedData?.pages;
    const rawTotal = pagination?.total ?? response.total ?? nestedData?.total;
    const pagesFromTotal =
      rawTotal !== undefined
        ? Math.ceil(Number(rawTotal) / PRODUCT_PAGE_SIZE)
        : 1;
    const parsedPages = Number(rawPages ?? pagesFromTotal);
    totalPages =
      Number.isFinite(parsedPages) && parsedPages >= 1
        ? Math.floor(parsedPages)
        : 1;
    page += 1;
  } while (page <= totalPages);

  return rawProducts
    .map((rawProduct): ProductOrderItem | null => {
      const raw = asRecord(rawProduct) ?? {};
      const product = mapProduct(raw);
      const rawCategory = asRecord(raw.category);
      const rawCategoryId = asRecord(raw.categoryId);
      const categoryIdFromProduct =
        [
          rawCategory?._id,
          rawCategory?.id,
          rawCategoryId?._id,
          rawCategoryId?.id,
          raw.categoryId,
        ].find(
          (value): value is string =>
            typeof value === "string" && value.length > 0,
        ) ??
        categories.find(
          (category) =>
            category.id === raw.category || category.name === product.category,
        )?.id;
      const category = categories.find(
        (item) => item.id === (categoryId ?? categoryIdFromProduct),
      );
      const resolvedCategoryName =
        categoryName || category?.name || product.category;
      const productType = String(raw.productType ?? "").toLowerCase();

      // The API's menu filter can include manufactured products marked
      // isIngredient by legacy data; only exclude actual raw/service items.
      if (
        productType === "raw_material" ||
        productType === "service" ||
        isRawIngredientName(resolvedCategoryName)
      ) {
        return null;
      }

      return {
        id: product.id,
        name: product.name,
        price: product.price,
        image: product.imageUrl,
        category: resolvedCategoryName,
        categoryId: categoryId ?? categoryIdFromProduct,
      };
    })
    .filter((product): product is ProductOrderItem => product !== null);
};

const isProductInCategory = (
  product: ProductOrderItem,
  categoryId: string,
  categoryName: string,
) => product.categoryId === categoryId || product.category === categoryName;

const mergeCategoryProducts = (
  current: ProductOrderItem[],
  fetched: ProductOrderItem[],
  categoryId: string,
  categoryName: string,
) => {
  let fetchedIndex = 0;
  const merged: ProductOrderItem[] = [];

  current.forEach((product) => {
    if (isProductInCategory(product, categoryId, categoryName)) {
      if (fetchedIndex < fetched.length) {
        merged.push(fetched[fetchedIndex]);
        fetchedIndex += 1;
      }
    } else {
      merged.push(product);
    }
  });

  const lastCategoryIndex = merged.reduce(
    (lastIndex, product, index) =>
      isProductInCategory(product, categoryId, categoryName) ? index : lastIndex,
    -1,
  );
  const insertionIndex =
    lastCategoryIndex < 0 ? merged.length : lastCategoryIndex + 1;
  merged.splice(insertionIndex, 0, ...fetched.slice(fetchedIndex));

  return merged;
};

const CatalogOrderPage = () => {
  const { t } = useTranslation();
  const {
    categories: storeCategories,
    getCategories,
    isFetchingCategories,
  } = useCategories();

  const [categories, setCategories] = useState<CategoryOrderItem[]>([]);
  const [products, setProducts] = useState<ProductOrderItem[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(ALL_CATEGORY_ID);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isFetchingAllProducts, setIsFetchingAllProducts] = useState(true);
  const [isFetchingCategoryProducts, setIsFetchingCategoryProducts] = useState(false);
  const isCategoryOrderDirty = useRef(false);
  const isProductOrderDirty = useRef(false);
  const categoryProductsCache = useRef(new Map<string, ProductOrderItem[]>());
  const categoryMappings = useMemo(
    () =>
      storeCategories
        .filter((category) => !isRawIngredientName(category.name))
        .map((category) => ({
          id: category.id,
          name: category.name,
          image: category.imageUrl,
        })),
    [storeCategories],
  );

  useEffect(() => {
    getCategories();
  }, [getCategories]);

  // Sync fetched data into local ordering state (without clobbering unsaved
  // edits). The backend (GET /categories, GET /products) already returns
  // these sorted by their persisted `order` — no client-side reordering
  // needed on load.
  useEffect(() => {
    if (isDirty) return;
    const mapped: CategoryOrderItem[] = storeCategories
      .filter((c) => !isRawIngredientName(c.name))
      .map((c) => ({ id: c.id, name: c.name, image: c.imageUrl }));
    setCategories(mapped);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeCategories]);

  useEffect(() => {
    if (isFetchingCategories) return;

    let active = true;
    setIsFetchingAllProducts(true);

    fetchCatalogProducts(undefined, undefined, categoryMappings)
      .then((mapped) => {
        if (!active) return;

        const withCategoryUpdates = [...categoryProductsCache.current.entries()].reduce(
          (allProducts, [categoryId, categoryProducts]) => {
            const category = categoryMappings.find((item) => item.id === categoryId);
            return category
              ? mergeCategoryProducts(
                  allProducts,
                  categoryProducts,
                  category.id,
                  category.name,
                )
              : allProducts;
          },
          mapped,
        );
        if (!isProductOrderDirty.current) {
          setProducts(withCategoryUpdates);
        }
      })
      .catch((error) => {
        console.error("Failed to load catalog products:", error);
        showErrorToast(t("Failed to load products"));
      })
      .finally(() => {
        if (active) setIsFetchingAllProducts(false);
      });

    return () => {
      active = false;
    };
  }, [categoryMappings, isFetchingCategories, t]);

  const selectedCategoryName = useMemo(
    () =>
      selectedCategoryId === ALL_CATEGORY_ID
        ? undefined
        : categories.find((c) => c.id === selectedCategoryId)?.name,
    [categories, selectedCategoryId],
  );

  useEffect(() => {
    if (
      isFetchingCategories ||
      selectedCategoryId === ALL_CATEGORY_ID ||
      !selectedCategoryName
    ) {
      setIsFetchingCategoryProducts(false);
      return;
    }

    let active = true;
    setIsFetchingCategoryProducts(true);

    fetchCatalogProducts(selectedCategoryId, selectedCategoryName, categoryMappings)
      .then((fetched) => {
        if (!active) return;

        categoryProductsCache.current.set(selectedCategoryId, fetched);
        if (!isProductOrderDirty.current) {
          setProducts((current) =>
            mergeCategoryProducts(
              current,
              fetched,
              selectedCategoryId,
              selectedCategoryName,
            ),
          );
        }
      })
      .catch((error) => {
        console.error("Failed to load products for category:", error);
        showErrorToast(t("Failed to load products"));
      })
      .finally(() => {
        if (active) setIsFetchingCategoryProducts(false);
      });

    return () => {
      active = false;
    };
  }, [
    categoryMappings,
    isFetchingCategories,
    selectedCategoryId,
    selectedCategoryName,
    t,
  ]);

  const handleReorderCategories = (next: CategoryOrderItem[]) => {
    setCategories(next);
    setIsDirty(true);
    isCategoryOrderDirty.current = true;
  };

  const handleReorderProducts = (next: ProductOrderItem[]) => {
    setProducts(next);
    setIsDirty(true);
    isProductOrderDirty.current = true;
  };

  const handleSaveEdits = async () => {
    if (!isDirty) return;
    setIsSaving(true);
    try {
      const reorderRequests: Promise<unknown>[] = [];
      if (isCategoryOrderDirty.current) {
        reorderRequests.push(reorderCategories(categories.map((c) => c.id)));
      }
      if (isProductOrderDirty.current) {
        reorderRequests.push(reorderProducts(products.map((p) => p.id)));
      }
      await Promise.all(reorderRequests);
      showSuccessToast(t("Catalog order saved successfully"));
      setIsDirty(false);
      isCategoryOrderDirty.current = false;
      isProductOrderDirty.current = false;
    } catch (err) {
      console.error("Failed to save catalog order:", err);
      showErrorToast(t("Failed to save catalog order"));
    } finally {
      setIsSaving(false);
    }
  };

  if (isFetchingCategories || isFetchingAllProducts) {
    return (
      <div className="flex min-h-[60vh] w-full items-center justify-center animate-in fade-in-50 duration-300">
        <List className="size-16 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <section className="w-full pb-10 animate-in fade-in-50 duration-300">
      {/* Top Header */}
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <HeaderLayout
          title={t("System Overview")}
          description={t("Manage your account and platform preferences")}
        />

        {/* Save Edits Button */}
        <button
          type="button"
          onClick={handleSaveEdits}
          disabled={!isDirty || isSaving}
          data-buttonactive={isDirty ? "True" : "False"}
          data-icononly="False"
          data-leading-icon="True"
          data-size="Large"
          data-trailing-icon="False"
          data-type={isDirty ? "Primary" : "Disable"}
          className={cn(
            "group h-14 px-7 py-4 rounded-[5px] inline-flex justify-center items-center gap-3 select-none transition-all duration-200",
            isDirty
              ? "bg-[#8F6900] hover:bg-[#785700] hover:shadow-lg text-white cursor-pointer shadow-md active:scale-[0.98]"
              : "bg-[#DCDCDC] text-[#8B8B8B] cursor-not-allowed"
          )}
        >
          {/* Save Icon */}
          <div className="size-4 relative overflow-hidden flex items-center justify-center shrink-0">
            <svg
              width="16"
              height="16"
              viewBox="0 0 18 18"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className={cn(
                "transition-all duration-200",
                isDirty ? "stroke-white group-hover:scale-110" : "stroke-[#8B8B8B]"
              )}
            >
              <path
                d="M11.4 2.25C11.7957 2.25564 12.1731 2.41738 12.45 2.7L15.3 5.55C15.5826 5.82695 15.7444 6.20435 15.75 6.6V14.25C15.75 14.6478 15.592 15.0294 15.3107 15.3107C15.0294 15.592 14.6478 15.75 14.25 15.75H3.75C3.35218 15.75 2.97064 15.592 2.68934 15.3107C2.40804 15.0294 2.25 14.6478 2.25 14.25V3.75C2.25 3.35218 2.40804 2.97064 2.68934 2.68934C2.97064 2.40804 3.35218 2.25 3.75 2.25H11.4Z"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M12.75 15.75V10.5C12.75 10.3011 12.671 10.1103 12.5303 9.96967C12.3897 9.82902 12.1989 9.75 12 9.75H6C5.80109 9.75 5.61032 9.82902 5.46967 9.96967C5.32902 10.1103 5.25 10.3011 5.25 10.5V15.75"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M5.25 2.25V5.25C5.25 5.44891 5.32902 5.63968 5.46967 5.78033C5.61032 5.92098 5.80109 6 6 6H11.25"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          {/* Button Text */}
          <span className="text-base font-semibold font-['Montserrat'] leading-6 whitespace-nowrap">
            {isSaving ? t("Saving...") : t("Save Edits")}
          </span>
        </button>
      </div>

      {/* Main Two Cards Layout */}
      <div className="flex flex-col xl:flex-row gap-6 items-start w-full">
        <CategoryOrderCard
          categories={categories}
          selectedCategoryId={selectedCategoryId}
          loading={isFetchingCategories}
          onSelectCategory={setSelectedCategoryId}
          onReorderCategories={handleReorderCategories}
        />

        <ProductOrderCard
          products={products}
          categoryName={selectedCategoryName}
          loading={
            isFetchingAllProducts ||
            (selectedCategoryId !== ALL_CATEGORY_ID && isFetchingCategoryProducts)
          }
          onReorderProducts={handleReorderProducts}
        />
      </div>
    </section>
  );
};

export default CatalogOrderPage;
