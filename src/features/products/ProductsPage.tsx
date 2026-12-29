import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Plus, ScanBarcode, Upload, Loader2, Coffee, LayoutGrid, List, SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import HeaderLayout from "@/layouts/HeaderLayout";
import DefaultButton from "@/shared/components/DefaultButton";
import DeleteDialog from "@/shared/components/DeleteDialog";
import DropdownSelect from "@/shared/components/DropdownSelect";
import SearchInputField from "@/shared/components/SearchInputField";
import { useTranslation } from "@/shared/i18n/useTranslation";
import { useCategories } from "@/features/categories";
import { useProducts } from "@/features/products";
import { api } from "@/config/api";
import { showSuccessToast, showErrorToast } from "@/shared/utils/toast";

import ProductsTabs from "./components/ProductsTabs";
import ProductsTable from "./components/ProductsTable";
import ProductsCards from "./components/ProductsCards";
import IngredientsTable from "./components/IngredientsTable";
import IngredientsCards from "./components/IngredientsCards";
import CategoriesTable from "./components/CategoriesTable";
import CategoriesCards from "./components/CategoriesCards";
import AddProductDialog from "./components/AddProductDialog";
import AddIngredientDialog from "./components/AddIngredientDialog";
import AddCategoryDialog from "./components/AddCategoryDialog";
import CategoryProductsDialog from "./components/CategoryProductsDialog";
import ReassignCategoryDialog from "./components/ReassignCategoryDialog";
import { categoriesApi } from "@/features/categories/api/categoriesApi";
import ImportDataDialog from "./components/ImportDataDialog";
import ScanProductDialog from "./components/ScanProductDialog";
import WhatsAppOfferDialog from "./components/WhatsAppOfferDialog";
import BulkAvailabilityDialog from "./components/BulkAvailabilityDialog";
import { getAllProducts, updateProduct as updateProductApi } from "./api/productsApi";
import { getSocket } from "@/shared/lib/socket";

import { formatUnit } from "./utils";
import { getProductErrorMessage } from "./utils/productHelpers";
import { mapProducts } from "./utils/productMappers";
import {
  INITIAL_CATEGORIES,
  INITIAL_INGREDIENTS,
  INITIAL_PRODUCTS,
  PRODUCT_CATEGORIES,
} from "./data";
import type {
  Category,
  CategoryFormData,
  Ingredient,
  IngredientFormData,
  Product,
  ProductFormData,
  ProductsTab,
} from "./types";
import type { DeleteDialogProps } from "@/shared/types/deleteDialog.types";

type DeleteTarget = {
  id: string | number;
  name: string;
  kind: "product" | "ingredient" | "category";
};

const DELETE_TYPE_LABEL: Record<DeleteTarget["kind"], DeleteDialogProps["type"]> =
{
  product: "product",
  ingredient: "ingredient",
  category: "category",
};


const ProductsPage = () => {
  const { t } = useTranslation();
  const [tab, setTab] = useState<ProductsTab>("products");
  const [viewMode, setViewMode] = useState<"table" | "grid">("grid");

  const {
    products,
    ingredients,
    pagination,
    togglingProductId,
    isFetchingProducts,
    isCreatingProduct,
    isUpdatingProduct,
    isDeletingProduct,
    isTogglingProduct,
    successMessage: productSuccessMessage,
    errors: productErrors,
    getProducts,
    getIngredients,
    createProduct,
    updateProduct,
    deleteProduct,
    toggleProductActive,
  } = useProducts();

  const {
    categories,
    togglingCategoryId,
    isFetchingCategories,
    isCreatingCategory,
    isUpdatingCategory,
    isTogglingCategory,
    isDeletingCategory,
    getCategories,
    createCategory,
    updateCategory,
    toggleCategoryStatus,
  } = useCategories();

  const [productSearch, setProductSearch] = useState("");
  const [ingredientSearch, setIngredientSearch] = useState("");
  const [categorySearch, setCategorySearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [isCategoryFilterOpen, setIsCategoryFilterOpen] = useState(false);
  const [page, setPage] = useState(1);

  const [categoriesLoaded, setCategoriesLoaded] = useState(false);
  const [productsLoaded, setProductsLoaded] = useState(false);

  const categoriesStarted = useRef(isFetchingCategories);
  const productsStarted = useRef(isFetchingProducts);

  useEffect(() => {
    if (isFetchingCategories) {
      categoriesStarted.current = true;
    } else if (categoriesStarted.current) {
      setCategoriesLoaded(true);
    }
  }, [isFetchingCategories]);

  useEffect(() => {
    if (isFetchingProducts) {
      productsStarted.current = true;
    } else if (productsStarted.current) {
      setProductsLoaded(true);
    }
  }, [isFetchingProducts]);

  useEffect(() => {
    getCategories();
  }, [getCategories]);

  const creationSourceRef = useRef<"product" | "recipe" | null>(null);

  // Open WhatsApp dialog only after product creation succeeds (not recipe)
  useEffect(() => {
    if (prevCreatingRef.current && !isCreatingProduct && !productErrors.create && productSuccessMessage) {
      if (creationSourceRef.current === "product") {
        setIsWhatsAppOpen(true);
      }
      creationSourceRef.current = null;
    }
    prevCreatingRef.current = isCreatingProduct;
  }, [isCreatingProduct, productErrors.create, productSuccessMessage]);

  // updateProductSuccess only patches the ONE edited product in the already-
  // fetched list — it was never refetching the others. "Add as Extra" and
  // its target products are merged into a product's `extras[]` server-side
  // at read time (see getLinkedExtrasMap), so toggling an ingredient's
  // "Add as Extra" off correctly updated that ingredient's own entry, but
  // every OTHER product that had shown it as an extra kept showing the
  // stale merged list from the last full fetch until the page was reloaded.
  useEffect(() => {
    if (prevUpdatingRef.current && !isUpdatingProduct && !productErrors.update && productSuccessMessage) {
      getProducts({ search: productSearch.trim() || undefined, category: categoryFilter !== "all" ? categoryFilter : undefined, page, limit: 100, productKind: "menu" });
    }
    prevUpdatingRef.current = isUpdatingProduct;
  }, [isUpdatingProduct, productErrors.update, productSuccessMessage, getProducts, productSearch, categoryFilter, page]);

  useEffect(() => {
    if (skipNextListFetchRef.current) {
      skipNextListFetchRef.current = false;
      return;
    }

    const delayDebounceId = setTimeout(() => {
      if (tab === "products") {
        getProducts({
          search: productSearch.trim() || undefined,
          category: categoryFilter !== "all" ? categoryFilter : undefined,
          page,
          limit: 100,
          productKind: "menu",
        });
      } else if (tab === "recipes") {
        getProducts({
          search: ingredientSearch.trim() || undefined,
          page,
          limit: 100,
          productKind: "ingredient",
        });
      }
    }, 300);

    return () => clearTimeout(delayDebounceId);
  }, [tab, productSearch, categoryFilter, ingredientSearch, page, getProducts]);

  // Dialogs
  const [isAddProductOpen, setIsAddProductOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editingIngredient, setEditingIngredient] = useState<Ingredient | null>(null);
  const [isAddIngredientOpen, setIsAddIngredientOpen] = useState(false);
  const [isAddCategoryOpen, setIsAddCategoryOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isScanOpen, setIsScanOpen] = useState(false);
  const [isWhatsAppOpen, setIsWhatsAppOpen] = useState(false);
  const [isBulkAvailabilityOpen, setIsBulkAvailabilityOpen] = useState(false);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [selectedIngredientIds, setSelectedIngredientIds] = useState<string[]>([]);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [isSavingBulkAvailability, setIsSavingBulkAvailability] = useState(false);
  const [selectedCategoryForProducts, setSelectedCategoryForProducts] = useState<Category | null>(null);
  const prevCreatingRef = useRef(false);
  const prevUpdatingRef = useRef(false);
  const productsSocketDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchCurrentProducts = useCallback(() => {
    if (tab === "products") {
      getProducts({
        search: productSearch.trim() || undefined,
        category: categoryFilter !== "all" ? categoryFilter : undefined,
        page,
        limit: 100,
        productKind: "menu",
      });
    } else if (tab === "recipes") {
      getProducts({
        search: ingredientSearch.trim() || undefined,
        page,
        limit: 100,
        productKind: "ingredient",
      });
    }
  }, [tab, productSearch, categoryFilter, ingredientSearch, page, getProducts]);

  const scheduleProductsRefresh = useCallback(() => {
    if (productsSocketDebounceRef.current) {
      clearTimeout(productsSocketDebounceRef.current);
    }
    productsSocketDebounceRef.current = setTimeout(fetchCurrentProducts, 300);
  }, [fetchCurrentProducts]);

  useEffect(() => {
    const socket = getSocket();
    const handleProductUpdate = () => scheduleProductsRefresh();
    const handleCategoryUpdate = () => {
      getCategories();
      scheduleProductsRefresh();
    };

    socket.on("connect", handleProductUpdate);
    socket.on("productUpdated", handleProductUpdate);
    socket.on("productCreated", handleProductUpdate);
    socket.on("productDeleted", handleProductUpdate);
    socket.on("inventoryUpdated", handleProductUpdate);
    socket.on("stockUpdated", handleProductUpdate);
    socket.on("availabilityUpdated", handleProductUpdate);
    socket.on("categoryUpdated", handleCategoryUpdate);
    socket.on("categoryCreated", handleCategoryUpdate);
    socket.on("categoryDeleted", handleCategoryUpdate);

    return () => {
      if (productsSocketDebounceRef.current) {
        clearTimeout(productsSocketDebounceRef.current);
      }
      socket.off("connect", handleProductUpdate);
      socket.off("productUpdated", handleProductUpdate);
      socket.off("productCreated", handleProductUpdate);
      socket.off("productDeleted", handleProductUpdate);
      socket.off("inventoryUpdated", handleProductUpdate);
      socket.off("stockUpdated", handleProductUpdate);
      socket.off("availabilityUpdated", handleProductUpdate);
      socket.off("categoryUpdated", handleCategoryUpdate);
      socket.off("categoryCreated", handleCategoryUpdate);
      socket.off("categoryDeleted", handleCategoryUpdate);
    };
  }, [scheduleProductsRefresh, getCategories]);

  useEffect(() => {
    if (isAddProductOpen && products.length === 0) {
      getIngredients();
    }
  }, [isAddProductOpen, products.length, getIngredients]);

  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  // Set when deleting a category fails because products still use it (409)
  // — opens ReassignCategoryDialog so the admin explicitly picks a
  // destination category instead of the delete just failing silently.
  const [reassignCategory, setReassignCategory] = useState<{
    id: string;
    name: string;
    productCount: number;
  } | null>(null);
  const [isReassigning, setIsReassigning] = useState(false);

  const isProducts = tab === "products";
  const isRecipes = tab === "recipes";
  const isCategories = tab === "categories";

  const skipNextListFetchRef = useRef(false);
  const handleTabChange = (nextTab: ProductsTab) => {
    if (nextTab === tab) return;

    setPage(1);
    setProductSearch("");
    setIngredientSearch("");
    setCategorySearch("");
    setCategoryFilter("all");
    setTab(nextTab);
    skipNextListFetchRef.current = true;

    if (nextTab === "products") {
      getProducts({ page: 1, limit: 100, productKind: "menu" });
    } else if (nextTab === "recipes") {
      getProducts({ page: 1, limit: 100, productKind: "ingredient" });
    }
  };

  const categoryFilterOptions = useMemo(
    () => [
      { label: t("All Categories"), value: "all" },
      ...categories.map((c) => ({ label: c.name, value: c.id })),
    ],
    [categories, t],
  );

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const pType = (p.productType || "").toLowerCase();
      const cat = (p.category || "").toLowerCase().trim();
      return (
        !p.isIngredient &&
        pType !== "raw_material" &&
        pType !== "service" &&
        cat !== "raw ingredients" &&
        cat !== "raw ingredient" &&
        cat !== "ingredients" &&
        cat !== "المكونات الخام"
      );
    });
  }, [products]);

  const filteredIngredients = useMemo(() => {
    if (tab !== "recipes") return [];
    return products
      .filter((p) => {
        const pType = (p.productType || "").toLowerCase();
        const cat = (p.category || "").toLowerCase().trim();
        return (
          p.isIngredient ||
          pType === "raw_material" ||
          pType === "service" ||
          cat === "raw ingredients" ||
          cat === "raw ingredient" ||
          cat === "ingredients" ||
          cat === "المكونات الخام"
        );
      })
      .map((p) => ({
        id: p.id,
        name: p.name,
        nameAr: p.nameAr,
        description: p.description || "",
        descriptionAr: p.descriptionAr || "",
        imageUrl: p.imageUrl,
        price: p.price,
        quantity: p.quantity ?? 0,
        unit: formatUnit(p.unit),
        recipe: p.recipe || [],
        isExtra: p.isExtra ?? false,
        extraTargetProductIds: p.extraTargetProductIds || [],
        barcode: p.barcode || "",
        isActive: p.isActive ?? p.available ?? true,
        productType: p.productType,
        category: p.category,
        categoryId: (p as any).categoryId || (categories.find((c) => c.name === p.category)?.id),
        showInApp: p.showInApp ?? false,
        showInPos: p.showInPos ?? false,
        isInfiniteStock: p.isInfiniteStock ?? false,
      }));
  }, [products, tab, categories]);

  // Feeds the "Select a reciepe" dropdown in the Add/Edit Product dialog's
  // recipe editor (both the product's own base recipe and each variant
  // option's recipe) — this must only offer actual ingredients to build a
  // recipe FROM, not every menu item on the catalog.
  //
  // This used to derive straight from `products` (the same array the
  // current tab's paginated list renders from). That broke two things at
  // once: the Products tab's own fetch had to keep asking the backend for
  // EVERY product AND ingredient mixed together just so this dropdown had
  // something to filter down to while on that tab — and because
  // pagination.pages was then built from that raw mixed total while the
  // visible list filtered ingredients back OUT for display, a `limit`-sized
  // page of raw documents could be made up entirely of ingredients,
  // rendering as a blank page of products even though pagination said
  // there was more to show (that's the "page 1/2 empty, page 3 has
  // products" bug). Fetched independently here instead, straight from the
  // backend's own productKind=ingredient filter, so it stays populated no
  // matter which tab/page is currently loaded into `products`.
  const [recipeIngredientSource, setRecipeIngredientSource] = useState<Product[]>([]);
  useEffect(() => {
    let cancelled = false;
    getAllProducts({ productKind: "ingredient", limit: 100 })
      .then((res) => {
        if (!cancelled) setRecipeIngredientSource(mapProducts(res.products || []));
      })
      .catch((error: unknown) => {
        if (!cancelled) showErrorToast(getProductErrorMessage(error));
      });
    return () => { cancelled = true; };
  }, []);

  const ingredientOptions = useMemo(() => {
    return recipeIngredientSource.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description || "",
      imageUrl: p.imageUrl,
      price: p.price,
      quantity: p.quantity ?? 0,
      unit: formatUnit(p.unit),
      isExtra: p.isExtra ?? false,
      extraTargetProductIds: p.extraTargetProductIds || [],
      barcode: p.barcode || "",
    }));
  }, [recipeIngredientSource]);

  const filteredCategories = useMemo(() => {
    if (!categorySearch.trim()) return categories;
    const q = categorySearch.toLowerCase().trim();
    return categories.filter((c) =>
      (c.name && c.name.toLowerCase().includes(q)) ||
      (c.nameAr && c.nameAr.toLowerCase().includes(q))
    );
  }, [categories, categorySearch]);

  // --- Mutations ------------------------------------------------------------

  const toggleProductAvailability = (id: string, available: boolean) => {
    toggleProductActive({ productId: id, isActive: available });
  };

  const handleBulkAvailabilitySave = async ({ showInApp, showInPos }: { showInApp: boolean; showInPos: boolean }) => {
    if (tab === "categories") {
      const selection = selectedCategoryIds.filter((id) => filteredCategories.some((category) => category.id === id));
      if (selection.length === 0) return;
      setIsSavingBulkAvailability(true);
      try {
        const results = await Promise.allSettled(
          selection.map((id) =>
            categoriesApi.updateCategory(id, { showInApp, showInPos }),
          ),
        );
        getCategories();
        if (results.some((result) => result.status === "rejected")) {
          showErrorToast(t("Failed to update category availability"));
          return;
        }
        showSuccessToast(t("Category availability updated"));
        setIsBulkAvailabilityOpen(false);
        setSelectedCategoryIds([]);
      } catch (err: any) {
        showErrorToast(err?.response?.data?.message || t("Failed to update category availability"));
      } finally {
        setIsSavingBulkAvailability(false);
      }
      return;
    }
    const sourceProducts = tab === "recipes" ? filteredIngredients : filteredProducts;
    const selection = tab === "recipes" ? selectedIngredientIds : selectedProductIds;
    const ids = selection.filter((id) => sourceProducts.some((product) => product.id === id));
    if (ids.length === 0) return;
    setIsSavingBulkAvailability(true);
    try {
      const results = await Promise.allSettled(
        ids.map((id) => {
          const formData = new FormData();
          formData.append("showInApp", String(showInApp));
          formData.append("showInPos", String(showInPos));
          return updateProductApi(id, formData);
        }),
      );
      fetchCurrentProducts();
      if (results.some((result) => result.status === "rejected")) {
        showErrorToast(t("Failed to update product availability"));
        return;
      }
      showSuccessToast(t("Product availability updated"));
      setIsBulkAvailabilityOpen(false);
      setSelectedProductIds([]);
      setSelectedIngredientIds([]);
    } catch (error: unknown) {
      showErrorToast(getProductErrorMessage(error));
    } finally {
      setIsSavingBulkAvailability(false);
    }
  };

  const toggleCategoryActive = (id: string, active: boolean) => {
    toggleCategoryStatus({ categoryId: id, isActive: active });
  };

  const handleSaveProduct = (data: ProductFormData) => {
    const formData = new FormData();
    formData.append("name", data.name.trim());
    if (data.nameAr && data.nameAr.trim()) {
      formData.append("nameAr", data.nameAr.trim());
      formData.append("name_ar", data.nameAr.trim());
    }
    formData.append("description", (data.description || "").trim());
    if (data.descriptionAr && data.descriptionAr.trim()) {
      formData.append("descriptionAr", data.descriptionAr.trim());
      formData.append("description_ar", data.descriptionAr.trim());
    }
    if (data.barcode !== undefined) {
      formData.append("barcode", data.barcode.trim());
    }
    formData.append("price", String(Number(data.price) || 0));
    formData.append("categoryId", data.category);
    formData.append("stockQty", String(Number(data.quantity) || 0));
    formData.append("productType", data.productType);
    formData.append("showInApp", String(data.showInApp ?? false));
    formData.append("showInPos", String(data.showInPos ?? false));
    formData.append("isInfiniteStock", String(data.isInfiniteStock ?? false));

    const mappedVariantGroups = data.variantGroups
      .filter((g) => g.name && g.name.trim())
      .map((g) => ({
        name: g.name.trim(),
        required: Boolean(g.required),
        options: (g.options || [])
          .filter((o) => (o.name || (o as any).label || "").trim())
          .map((o) => {
            const optName = (o.name || (o as any).label || "").trim();
            return {
              name: optName,
              label: optName,
              priceAdjustment: Number(o.price) || 0,
              recipe: (o.recipe || []).map((r) => {
                const matId =
                  typeof r.material === "object" && r.material !== null
                    ? String((r.material as any)._id || (r.material as any).id || "")
                    : String(r.material || (r as any).ingredientId || "");
                return {
                  material: matId,
                  ingredientId: matId,
                  name: r.name || "",
                  price: Number(r.price) || 0,
                  quantity: Number(r.quantity) || 0,
                  unit: r.unit || "pcs",
                  ingredientUnit: r.ingredientUnit || r.unit || "pcs",
                };
              }),
            };
          }),
      }));
    formData.append("variantGroups", JSON.stringify(mappedVariantGroups));

    const seenExtraNames = new Set<string>();
    const mappedExtras: any[] = [];

    for (const e of data.extras || []) {
      const normName = (e.name || "").trim().toLowerCase();
      if (!normName || seenExtraNames.has(normName)) continue;
      seenExtraNames.add(normName);

      // AddProductDialog sets extra.id = the source ingredient's id for
      // anything pulled from "Extras Included" (mapFromTargeted) — a truly
      // custom extra's id is its own saved subdocument id, which never
      // matches a real ingredient. Only send ingredientId when it's a real
      // one, so the backend knows to recompute this extra's price from the
      // ingredient's per-unit price instead of trusting whatever price this
      // client display already shows.
      const matchedIngredient = ingredients.find((ing: any) => String(ing.id) === String(e.id));

      mappedExtras.push({
        id: e.id,
        name: e.name.trim(),
        ...(matchedIngredient ? { ingredientId: matchedIngredient.id } : {}),
        price: Number(e.price) || 0,
        isActive: e.active !== false,
        quantity: Number(e.quantity) || 30,
        unit: e.unit || "ml",
        recipe: (e.recipe || []).map((r) => ({
          material: r.material,
          ingredientId: r.material,
          name: r.name,
          price: Number(r.price) || 0,
          quantity: Number(r.quantity) || 0,
          unit: r.unit || "pcs",
          ingredientUnit: r.ingredientUnit || r.unit || "pcs",
        })),
      });
    }
    formData.append("extras", JSON.stringify(mappedExtras));

    // If the product's real recipe failed to load when the edit dialog
    // opened, form.recipe is just the stale initial empty array, not a
    // confirmed "no recipe" — sending it here would clear the stored recipe.
    // Leave the "recipe" field out entirely so it remains untouched.
    if (!data.recipeFetchFailed) {
      const mappedRecipe = (data.recipe || []).map((r) => {
        const matId =
          typeof r.material === "object" && r.material !== null
            ? String((r.material as any)._id || (r.material as any).id || "")
            : String(r.material || (r as any).ingredientId || "");
        return {
          material: matId,
          ingredientId: matId,
          name: r.name || "",
          price: Number(r.price) || 0,
          quantity: Number(r.quantity) || 0,
          unit: r.unit || "pcs",
          ingredientUnit: r.ingredientUnit || r.unit || "pcs",
        };
      });
      formData.append("recipe", JSON.stringify(mappedRecipe));
    }

    if (data.imageFile) {
      formData.append("images", data.imageFile);
    }
    if (data.removeImage) {
      formData.append("removeImage", "true");
    }

    if (editingProduct) {
      updateProduct({ productId: editingProduct.id, formData });
    } else {
      creationSourceRef.current = "product";
      createProduct(formData);
    }
    // WhatsApp dialog opens automatically after confirmed success for products (see useEffect above)
  };

  const handleAddIngredient = (data: IngredientFormData) => {
    const rawIngredientsCat = categories.find((c) => {
      const name = (c.name || "").trim().toLowerCase();
      return (
        name === "raw ingredients" ||
        name === "raw ingredient" ||
        name === "ingredients" ||
        name === "المكونات الخام" ||
        name === "مواد خام" ||
        name === "مكونات خام"
      );
    });
    const categoryId =
      rawIngredientsCat?.id ||
      (editingIngredient as any)?.categoryId ||
      (editingIngredient as any)?.category?.id;
    if (!categoryId) {
      showErrorToast(t("Raw Ingredients category not found"));
      return;
    }

    const formData = new FormData();
    formData.append("name", data.name.trim());
    if (data.nameAr && data.nameAr.trim()) {
      formData.append("nameAr", data.nameAr.trim());
    }
    formData.append("description", data.description.trim());
    if (data.descriptionAr && data.descriptionAr.trim()) {
      formData.append("descriptionAr", data.descriptionAr.trim());
      formData.append("description_ar", data.descriptionAr.trim());
    }
    if (data.barcode !== undefined) {
      formData.append("barcode", data.barcode.trim());
    }
    formData.append("price", String(Number(data.price) || 0));
    formData.append("categoryId", categoryId);
    formData.append("stockQty", String(Number(data.quantity) || 0));
    formData.append("unit", data.unit || "g");
    formData.append("productType", data.productType || "raw_material");
    formData.append("isIngredient", "true");
    formData.append("showInApp", String(data.showInApp ?? false));
    formData.append("showInPos", String(data.showInPos ?? false));
    formData.append("isInfiniteStock", String(data.isInfiniteStock ?? false));
    formData.append("isExtra", String(Boolean(data.isExtra)));
    formData.append("extraQuantity", String(Number(data.extraQuantity ?? data.quantity) || 0));
    formData.append(
      "extraTargetProductIds",
      JSON.stringify(data.extraTargetProductIds || [])
    );
    formData.append("variantGroups", JSON.stringify([]));
    formData.append("extras", JSON.stringify([]));

    // See the matching guard in handleSaveProduct — a failed recipe fetch
    // must not result in sending an empty "recipe" that deletes the real one.
    if (!data.recipeFetchFailed) {
      const mappedRecipe = (data.recipe || []).map((r) => {
        const matId =
          typeof r.material === "object" && r.material !== null
            ? String((r.material as any)._id || (r.material as any).id || "")
            : String(r.material || (r as any).ingredientId || "");
        return {
          material: matId,
          ingredientId: matId,
          name: r.name || "",
          price: Number(r.price) || 0,
          quantity: Number(r.quantity) || 0,
          unit: r.unit || "pcs",
          ingredientUnit: r.ingredientUnit || r.unit || "pcs",
        };
      });
      formData.append("recipe", JSON.stringify(mappedRecipe));
    }

    if (data.imageFile) {
      formData.append("images", data.imageFile);
    }
    if (data.removeImage) {
      formData.append("removeImage", "true");
    }

    if (editingIngredient) {
      updateProduct({ productId: editingIngredient.id, formData });
    } else {
      creationSourceRef.current = "recipe";
      createProduct(formData);
    }
  };

  const handleAddCategory = (data: CategoryFormData) => {
    if (editingCategory) {
      if (data.imageFile) {
        const formData = new FormData();
        formData.append("name", data.name.trim());
        if (data.nameAr && data.nameAr.trim()) {
          formData.append("nameAr", data.nameAr.trim());
        }
        formData.append("image", data.imageFile);
        formData.append("kitchenType", data.kitchenType || "");
        updateCategory(editingCategory.id, formData);
      } else {
        const payload: any = {
          name: data.name.trim(),
          ...(data.nameAr && data.nameAr.trim() ? { nameAr: data.nameAr.trim() } : {}),
          kitchenType: data.kitchenType ?? null,
        };
        if (data.removeImage) {
          payload.image = "";
          payload.removeImage = true;
        }
        updateCategory(editingCategory.id, payload);
      }
    } else {
      if (data.imageFile) {
        const formData = new FormData();
        formData.append("name", data.name.trim());
        if (data.nameAr && data.nameAr.trim()) {
          formData.append("nameAr", data.nameAr.trim());
          formData.append("name_ar", data.nameAr.trim());
        }
        formData.append("image", data.imageFile);
        if (data.kitchenType) formData.append("kitchenType", data.kitchenType);
        createCategory(formData as any);
      } else {
        createCategory({
          name: data.name.trim(),
          ...(data.nameAr && data.nameAr.trim() ? { nameAr: data.nameAr.trim(), name_ar: data.nameAr.trim() } : {}),
          ...(data.kitchenType ? { kitchenType: data.kitchenType } : {}),
        });
      }
    }
  };

  const handleImportProducts = async (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    setIsImporting(true);
    try {
      const { data } = await api.post("/products/bulk-import", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const importResult = data?.data ?? data;
      const created = Number(importResult?.created) || 0;
      const skipped = Number(importResult?.skipped) || 0;
      if (skipped > 0) {
        showErrorToast(t(`Imported ${created} product(s), ${skipped} row(s) skipped`));
      } else {
        showSuccessToast(t(`Imported ${created} product(s)`));
      }
      setIsImportOpen(false);
      getProducts({
        page: 1,
        limit: 100,
        productKind: tab === "recipes" ? "ingredient" : "menu",
      });
    } catch (err: any) {
      showErrorToast(err?.response?.data?.message || t("Failed to import products"));
    } finally {
      setIsImporting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const { id, kind, name } = deleteTarget;
    if (kind === "product" || kind === "ingredient") {
      deleteProduct({ productId: String(id) });
      setDeleteTarget(null);
      return;
    }
    if (kind === "category") {
      // Called directly (not through the Redux action) so a 409 "still has
      // products" response can be caught right here and turned into the
      // reassign-category prompt, instead of just failing silently.
      try {
        await categoriesApi.deleteCategory(String(id));
        showSuccessToast(t("Category deleted"));
        getCategories();
      } catch (err: any) {
        if (err?.response?.status === 409) {
          const match = String(err?.response?.data?.message || "").match(/(\d+)/);
          setReassignCategory({
            id: String(id),
            name,
            productCount: match ? Number(match[1]) : 0,
          });
        } else {
          showErrorToast(err?.response?.data?.message || t("Failed to delete category"));
        }
      }
      setDeleteTarget(null);
    }
  };

  const handleReassignConfirm = async (targetCategoryId?: string) => {
    if (!reassignCategory) return;
    setIsReassigning(true);
    try {
      await categoriesApi.deleteCategory(
        reassignCategory.id,
        targetCategoryId
          ? { reassignTo: targetCategoryId }
          : { deleteProducts: true },
      );
      showSuccessToast(
        targetCategoryId
          ? t("Category deleted — products moved")
          : t("Category deleted — products permanently deleted"),
      );
      getCategories();
      setReassignCategory(null);
    } catch (err: any) {
      showErrorToast(
        err?.response?.data?.message ||
          (targetCategoryId ? t("Failed to move products") : t("Failed to delete products")),
      );
    } finally {
      setIsReassigning(false);
    }
  };

  // --- Header config per tab ------------------------------------------------

  const headerTitle = isRecipes ? t("Ingredients") : t("Products");
  const headerDescription = isRecipes
    ? t("These ingredients will be used in product recipes.")
    : t("Manage your bakery and coffee menu");

  const primaryButton = isRecipes
    ? {
      text: t("Add New Ingredient"),
      onClick: () => setIsAddIngredientOpen(true),
    }
    : isCategories
      ? {
        text: t("Add New Category"),
        onClick: () => {
          setEditingCategory(null);
          setIsAddCategoryOpen(true);
        },
      }
      : {
        text: t("Add New Product"),
        onClick: () => {
          setEditingProduct(null);
          setIsAddProductOpen(true);
        },
      };

  const isLoading = !categoriesLoaded || !productsLoaded;

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] w-full items-center justify-center">
        <Coffee className="size-16 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <section className="animate-in fade-in-50 duration-300">
      {isCategoryFilterOpen && (
        <div className="pointer-events-none fixed inset-0 z-40 bg-black/40" />
      )}

      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <HeaderLayout title={headerTitle} description={headerDescription} />

        <div className="flex flex-wrap items-center gap-4 md:flex-nowrap">
          <DefaultButton
            data={{
              buttonText: t("import data"),
              icon: <Upload className="size-[18px] text-[#9524E4] transition-transform duration-200 group-hover/import:-translate-y-0.5" />,
              onClick: () => setIsImportOpen(true),
              className:
                "group/import px-3 gap-2 border border-[#7E00D7] bg-[#F3E9FA] text-[#9524E4] hover:bg-[#F3E9FA] hover:text-[#9524E4] hover:border-[#7E00D7] hover:shadow-xs active:scale-[0.98] transition-all duration-200 shadow-none ring-0 focus:ring-0",
            }}
          />
          {(isProducts || isRecipes || isCategories) && (
            <DefaultButton
              data={{
                buttonText: t("Availability"),
                icon: <SlidersHorizontal className="size-[18px] transition-transform duration-200 group-hover/avail:scale-110" />,
                onClick: () => setIsBulkAvailabilityOpen(true),
                className: "group/avail px-3 gap-2 border border-primary bg-white text-primary hover:bg-[#F5F0EA] hover:text-primary hover:shadow-xs active:scale-[0.98] transition-all duration-200",
              }}
            />
          )}
          <DefaultButton
            data={{
              buttonText: t("Scan Product"),
              icon: <ScanBarcode className="size-[18px] transition-transform duration-200 group-hover/scan:scale-110" />,
              onClick: () => setIsScanOpen(true),
              className:
                "group/scan px-3 gap-2 border-0 bg-[#F5F0EA] text-primary hover:bg-[#F5F0EA] hover:text-primary hover:shadow-xs active:scale-[0.98] transition-all duration-200",
            }}
          />
          <DefaultButton
            data={{
              buttonText: primaryButton.text,
              icon: <Plus className="size-4.5 transition-transform duration-200 group-hover:rotate-90" />,
              className: "group px-3 gap-2 hover:shadow-xs active:scale-[0.98] transition-all duration-200",
              onClick: primaryButton.onClick,
            }}
          />
        </div>
      </div>

      <ProductsTabs active={tab} onChange={handleTabChange} />

      {isProducts && (
        <>
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex-1">
              <SearchInputField
                value={productSearch}
                onChange={(val) => {
                  setProductSearch(val);
                  setPage(1);
                }}
                placeholder={t("Search products...")}
              />
            </div>
            <div className="sm:w-72">
              <DropdownSelect
                options={categoryFilterOptions}
                selected={categoryFilter}
                onSelect={(val) => {
                  setCategoryFilter(val);
                  setPage(1);
                }}
                onOpenChange={setIsCategoryFilterOpen}
                placeholder={t("All Categories")}
                align="end"
                className="md:w-full"
                contentClassName="md:w-[var(--radix-dropdown-menu-trigger-width)]"
              />
            </div>

            {/* View Mode Toggle Control (Figma specification) */}
            <div className="flex h-[56px] items-center justify-center gap-4 rounded-[12px] bg-[#F5F0EA] px-3 py-1 shrink-0 overflow-hidden">
              <button
                type="button"
                onClick={() => setViewMode("table")}
                aria-label={t("Table view")}
                className={cn(
                  "flex cursor-pointer items-center justify-center transition-all duration-150 active:scale-95",
                  viewMode === "table"
                    ? "rounded-[6px] bg-white px-3 py-1.5 shadow-xs"
                    : "p-1.5 text-black hover:opacity-80"
                )}
              >
                <List className="size-6 text-black" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                aria-label={t("Grid view")}
                className={cn(
                  "flex cursor-pointer items-center justify-center transition-all duration-150 active:scale-95",
                  viewMode === "grid"
                    ? "rounded-[6px] bg-white px-3 py-1.5 shadow-xs"
                    : "p-1.5 text-black hover:opacity-80"
                )}
              >
                <LayoutGrid className="size-6 text-black" />
              </button>
            </div>
          </div>

          {isFetchingProducts ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="size-8 animate-spin text-primary" />
            </div>
          ) : (
            <>
              {viewMode === "grid" ? (
                <ProductsCards
                  products={filteredProducts}
                  togglingProductId={togglingProductId}
                  isLoading={false}
                  isMutating={
                    isCreatingProduct ||
                    isUpdatingProduct ||
                    isDeletingProduct ||
                    isTogglingProduct
                  }
                  onToggleAvailability={toggleProductAvailability}
                  onEdit={(product) => {
                    setEditingProduct(product);
                    setIsAddProductOpen(true);
                  }}
                  onDelete={(product) =>
                    setDeleteTarget({
                      id: product.id,
                      name: product.name,
                      kind: "product",
                    })
                  }
                  selectedIds={selectedProductIds}
                  onSelectedIdsChange={setSelectedProductIds}
                />
              ) : (
                <ProductsTable
                  products={filteredProducts}
                  togglingProductId={togglingProductId}
                  isLoading={false}
                  isMutating={
                    isCreatingProduct ||
                    isUpdatingProduct ||
                    isDeletingProduct ||
                    isTogglingProduct
                  }
                  onToggleAvailability={toggleProductAvailability}
                  onEdit={(product) => {
                    setEditingProduct(product);
                    setIsAddProductOpen(true);
                  }}
                  onDelete={(product) =>
                    setDeleteTarget({
                      id: product.id,
                      name: product.name,
                      kind: "product",
                    })
                  }
                  selectedIds={selectedProductIds}
                  onSelectedIdsChange={setSelectedProductIds}
                />
              )}

              {/* Pagination Controls */}
              {pagination && pagination.pages > 1 && (
                <div className="mt-6 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={page === 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="flex size-9 items-center justify-center rounded-[8px] border border-[#E5E5E5] bg-white text-[#28293D] hover:bg-[#F5F0EA] disabled:opacity-50 disabled:hover:bg-white cursor-pointer"
                  >
                    &lt;
                  </button>
                  {Array.from({ length: pagination.pages }, (_, i) => i + 1).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPage(p)}
                      className={cn(
                        "flex size-9 items-center justify-center rounded-[8px] text-[14px] font-semibold transition-colors cursor-pointer",
                        p === page
                          ? "bg-primary text-white"
                          : "border border-[#E5E5E5] bg-white text-[#28293D] hover:bg-[#F5F0EA]"
                      )}
                    >
                      {p}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={page === pagination.pages}
                    onClick={() => setPage((p) => Math.min(pagination.pages, p + 1))}
                    className="flex size-9 items-center justify-center rounded-[8px] border border-[#E5E5E5] bg-white text-[#28293D] hover:bg-[#F5F0EA] disabled:opacity-50 disabled:hover:bg-white cursor-pointer"
                  >
                    &gt;
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}

      {isRecipes && (
        <>
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex-1">
              <SearchInputField
                value={ingredientSearch}
                onChange={(val) => {
                  setIngredientSearch(val);
                  setPage(1);
                }}
                placeholder={t("Search recipes...")}
              />
            </div>

            {/* View Mode Toggle Control (Figma specification) */}
            <div className="flex h-[56px] items-center justify-center gap-4 rounded-[12px] bg-[#F5F0EA] px-3 py-1 shrink-0 overflow-hidden">
              <button
                type="button"
                onClick={() => setViewMode("table")}
                aria-label={t("Table view")}
                className={cn(
                  "flex cursor-pointer items-center justify-center transition-all duration-150 active:scale-95",
                  viewMode === "table"
                    ? "rounded-[6px] bg-white px-3 py-1.5 shadow-xs"
                    : "p-1.5 text-black hover:opacity-80"
                )}
              >
                <List className="size-6 text-black" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                aria-label={t("Grid view")}
                className={cn(
                  "flex cursor-pointer items-center justify-center transition-all duration-150 active:scale-95",
                  viewMode === "grid"
                    ? "rounded-[6px] bg-white px-3 py-1.5 shadow-xs"
                    : "p-1.5 text-black hover:opacity-80"
                )}
              >
                <LayoutGrid className="size-6 text-black" />
              </button>
            </div>
          </div>

          {isFetchingProducts ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="size-8 animate-spin text-primary" />
            </div>
          ) : (
            <>
              {viewMode === "grid" ? (
                <IngredientsCards
                  ingredients={filteredIngredients}
                  isLoading={isFetchingProducts}
                  onEdit={(ingredient) => {
                    setEditingIngredient(ingredient);
                    setIsAddIngredientOpen(true);
                  }}
                  onDelete={(ingredient) =>
                    setDeleteTarget({
                      id: ingredient.id,
                      name: ingredient.name,
                      kind: "ingredient",
                    })
                  }
                  selectedIds={selectedIngredientIds}
                  onSelectedIdsChange={setSelectedIngredientIds}
                />
              ) : (
                <IngredientsTable
                  ingredients={filteredIngredients}
                  onEdit={(ingredient) => {
                    setEditingIngredient(ingredient);
                    setIsAddIngredientOpen(true);
                  }}
                  onDelete={(ingredient) =>
                    setDeleteTarget({
                      id: ingredient.id,
                      name: ingredient.name,
                      kind: "ingredient",
                    })
                  }
                  selectedIds={selectedIngredientIds}
                  onSelectedIdsChange={setSelectedIngredientIds}
                />
              )}

              {/* Pagination Controls */}
              {pagination && pagination.pages > 1 && (
                <div className="mt-6 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={page === 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="flex size-9 items-center justify-center rounded-[8px] border border-[#E5E5E5] bg-white text-[#28293D] hover:bg-[#F5F0EA] disabled:opacity-50 disabled:hover:bg-white cursor-pointer"
                  >
                    &lt;
                  </button>
                  {Array.from({ length: pagination.pages }, (_, i) => i + 1).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPage(p)}
                      className={cn(
                        "flex size-9 items-center justify-center rounded-[8px] text-[14px] font-semibold transition-colors cursor-pointer",
                        p === page
                          ? "bg-primary text-white"
                          : "border border-[#E5E5E5] bg-white text-[#28293D] hover:bg-[#F5F0EA]"
                      )}
                    >
                      {p}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={page === pagination.pages}
                    onClick={() => setPage((p) => Math.min(pagination.pages, p + 1))}
                    className="flex size-9 items-center justify-center rounded-[8px] border border-[#E5E5E5] bg-white text-[#28293D] hover:bg-[#F5F0EA] disabled:opacity-50 disabled:hover:bg-white cursor-pointer"
                  >
                    &gt;
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}

      {isCategories && (
        <>
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex-1">
              <SearchInputField
                value={categorySearch}
                onChange={(val) => {
                  setCategorySearch(val);
                }}
                placeholder={t("Search categories...")}
              />
            </div>

            {/* View Mode Toggle Control (Figma specification) */}
            <div className="flex h-[56px] items-center justify-center gap-4 rounded-[12px] bg-[#F5F0EA] px-3 py-1 shrink-0 overflow-hidden">
              <button
                type="button"
                onClick={() => setViewMode("table")}
                aria-label={t("Table view")}
                className={cn(
                  "flex cursor-pointer items-center justify-center transition-all",
                  viewMode === "table"
                    ? "rounded-[6px] bg-white px-3 py-1.5 shadow-xs"
                    : "p-1.5 text-black hover:opacity-80"
                )}
              >
                <List className="size-6 text-black" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                aria-label={t("Grid view")}
                className={cn(
                  "flex cursor-pointer items-center justify-center transition-all",
                  viewMode === "grid"
                    ? "rounded-[6px] bg-white px-3 py-1.5 shadow-xs"
                    : "p-1.5 text-black hover:opacity-80"
                )}
              >
                <LayoutGrid className="size-6 text-black" />
              </button>
            </div>
          </div>

          {viewMode === "grid" ? (
            <CategoriesCards
              categories={filteredCategories}
              togglingCategoryId={togglingCategoryId}
              isLoading={isFetchingCategories}
              isMutating={isTogglingCategory || isDeletingCategory || isUpdatingCategory}
              onToggleActive={toggleCategoryActive}
              onDelete={(category) =>
                setDeleteTarget({
                  id: category.id,
                  name: category.name,
                  kind: "category",
                })
              }
              onEdit={(category) => {
                setEditingCategory(category);
                setIsAddCategoryOpen(true);
              }}
              onCardClick={(category) => {
                setSelectedCategoryForProducts(category);
              }}
              selectedIds={selectedCategoryIds}
              onSelectedIdsChange={setSelectedCategoryIds}
            />
          ) : (
            <CategoriesTable
              categories={filteredCategories}
              togglingCategoryId={togglingCategoryId}
              isLoading={isFetchingCategories}
              isMutating={isTogglingCategory || isDeletingCategory || isUpdatingCategory}
              onToggleActive={toggleCategoryActive}
              onDelete={(category) =>
                setDeleteTarget({
                  id: category.id,
                  name: category.name,
                  kind: "category",
                })
              }
              onEdit={(category) => {
                setEditingCategory(category);
                setIsAddCategoryOpen(true);
              }}
              onRowClick={(category) => {
                setSelectedCategoryForProducts(category);
              }}
              selectedIds={selectedCategoryIds}
              onSelectedIdsChange={setSelectedCategoryIds}
            />
          )}
        </>
      )}

      {/* Dialogs */}
      {isBulkAvailabilityOpen && (
        <BulkAvailabilityDialog
          open
          onOpenChange={setIsBulkAvailabilityOpen}
          mode={isCategories ? "categories" : isRecipes ? "recipes" : "products"}
          products={(isRecipes ? filteredIngredients : isCategories ? (filteredCategories as unknown as Product[]) : filteredProducts) as unknown as Product[]}
          categories={filteredCategories as any}
          selectedIds={isCategories ? selectedCategoryIds : isRecipes ? selectedIngredientIds : selectedProductIds}
          onSelectedIdsChange={isCategories ? setSelectedCategoryIds : isRecipes ? setSelectedIngredientIds : setSelectedProductIds}
          saving={isSavingBulkAvailability}
          onSave={handleBulkAvailabilitySave}
        />
      )}

      <AddProductDialog
        open={isAddProductOpen}
        editingProduct={editingProduct}
        onOpenChange={(open) => {
          setIsAddProductOpen(open);
          if (!open) setEditingProduct(null);
        }}
        ingredients={ingredientOptions}
        categories={categories}
        isSaving={isCreatingProduct || isUpdatingProduct}
        onSave={handleSaveProduct}
      />

      <AddIngredientDialog
        open={isAddIngredientOpen}
        editingIngredient={editingIngredient}
        categories={categories}
        products={products}
        onOpenChange={(open) => {
          setIsAddIngredientOpen(open);
          if (!open) setEditingIngredient(null);
        }}
        isSaving={isCreatingProduct || isUpdatingProduct}
        onSave={handleAddIngredient}
      />

      <AddCategoryDialog
        open={isAddCategoryOpen}
        editingCategory={editingCategory}
        onOpenChange={(open) => {
          setIsAddCategoryOpen(open);
          if (!open) setEditingCategory(null);
        }}
        isSaving={isCreatingCategory || isUpdatingCategory}
        onSave={handleAddCategory}
      />

      <CategoryProductsDialog
        open={!!selectedCategoryForProducts}
        onOpenChange={(open) => {
          if (!open) setSelectedCategoryForProducts(null);
        }}
        category={selectedCategoryForProducts}
        onEditProduct={(product) => {
          setSelectedCategoryForProducts(null);
          setEditingProduct(product);
          setIsAddProductOpen(true);
        }}
      />

      <ImportDataDialog
        open={isImportOpen}
        onOpenChange={setIsImportOpen}
        onUpload={handleImportProducts}
        isUploading={isImporting}
      />

      <ScanProductDialog
        open={isScanOpen}
        onOpenChange={setIsScanOpen}
        onProductFound={(product) => {
          setEditingProduct(product);
          setIsAddProductOpen(true);
        }}
      />


      <WhatsAppOfferDialog
        open={isWhatsAppOpen}
        onOpenChange={setIsWhatsAppOpen}
        onSend={() => setIsWhatsAppOpen(false)}
      />

      <DeleteDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        data={{
          item: deleteTarget?.name ?? "",
          type: deleteTarget ? DELETE_TYPE_LABEL[deleteTarget.kind] : "product",
          typeBeforeName: true,
        }}
        onConfirm={handleConfirmDelete}
      />

      <ReassignCategoryDialog
        open={!!reassignCategory}
        categoryName={reassignCategory?.name ?? ""}
        productCount={reassignCategory?.productCount ?? 0}
        categories={categories.filter((c) => c.id !== reassignCategory?.id)}
        isSubmitting={isReassigning}
        onOpenChange={(open) => !open && setReassignCategory(null)}
        onConfirm={handleReassignConfirm}
      />
    </section>
  );
};

export default ProductsPage;
