import { Fragment, useMemo, useState, type FormEvent } from "react";
import {
  ArrowLeftRight,
  Image as ImageIcon,
  Minus,
  Plus,
  Trash2,
} from "lucide-react";
import type { Product } from "@/features/products/types";
import { Button } from "@/shared/components/ui/button";
import { Checkbox } from "@/shared/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/shared/components/ui/dialog";
import { Input } from "@/shared/components/ui/input";
import DropdownSelect from "@/shared/components/DropdownSelect";
import type {
  ComboChoiceGroup,
  ComboDeal,
  ComboFixedItem,
  ComboItem,
  ComboWriteRequest,
} from "../types";
import { getComboPreviewProducts } from "../comboPreview";
import { ComboThemeArtwork, ComboTypeBadge } from "./ComboThemeArtwork";

interface CreateComboDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  products: Product[];
  isLoadingProducts: boolean;
  onProductSearchChange: (query: string) => void;
  onSave: (combo: ComboWriteRequest) => void;
  editingCombo?: ComboDeal;
}

type ComboDialogContentProps = Omit<CreateComboDialogProps, "isOpen">;

interface ComboFormValues {
  name: string;
  nameAr: string;
  description: string;
  descriptionAr: string;
  price: string;
  originalPrice: string;
  type: string;
  items: ComboItem[];
}

const COMBO_TYPES = ["Default", "Christmas", "Ramadan", "Seasonal"];

const createEmptyForm = (): ComboFormValues => ({
  name: "",
  nameAr: "",
  description: "",
  descriptionAr: "",
  price: "",
  originalPrice: "",
  type: "Default",
  items: [],
});

const createFormValues = (combo?: ComboDeal): ComboFormValues =>
  combo
    ? {
        name: combo.name,
        nameAr: combo.nameAr,
        description: combo.description,
        descriptionAr: combo.descriptionAr,
        price: String(combo.price),
        originalPrice:
          combo.originalPrice === undefined ? "" : String(combo.originalPrice),
        type: combo.type,
        items: combo.items,
      }
    : createEmptyForm();

const createId = () => crypto.randomUUID();

const fieldClassName =
  "h-9 rounded-[9px] border-[#E5E5E5] px-3 text-[13px] placeholder:text-[#A3A3A3]";

const Field = ({
  label,
  required = false,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) => (
  <label className="flex min-w-0 flex-1 flex-col gap-2 text-[12px] font-medium text-[#333333]">
    <span>
      {label}
      {required && <span className="text-[#C90000]">*</span>}
    </span>
    {children}
  </label>
);

const formatPrice = (value: number) =>
  new Intl.NumberFormat("en-EG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

const formatSavings = (value: number) =>
  new Intl.NumberFormat("en-EG", {
    maximumFractionDigits: 2,
  }).format(value);

const ComboDialogContent = ({
  onOpenChange,
  products,
  isLoadingProducts,
  onProductSearchChange,
  onSave,
  editingCombo,
}: ComboDialogContentProps) => {
  const [form, setForm] = useState<ComboFormValues>(() =>
    createFormValues(editingCombo),
  );
  const [errors, setErrors] = useState<string[]>([]);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);

  const productsById = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products],
  );
  const productDropdownOptions = useMemo(
    () =>
      products.map((product) => ({
        value: product.id,
        label: `${product.name} — EGP ${formatPrice(product.price)}`,
      })),
    [products],
  );
  const previewProducts = useMemo(
    () => getComboPreviewProducts(form.items, productsById),
    [form.items, productsById],
  );
  const price = Number(form.price);
  const originalPrice = Number(form.originalPrice);

  const updateForm = <K extends keyof ComboFormValues>(
    key: K,
    value: ComboFormValues[K],
  ) => setForm((current) => ({ ...current, [key]: value }));

  const updateItem = (itemId: string, update: (item: ComboItem) => ComboItem) =>
    setForm((current) => ({
      ...current,
      items: current.items.map((item) =>
        item.id === itemId ? update(item) : item,
      ),
    }));

  const addFixedItem = () => {
    const item: ComboFixedItem = {
      id: createId(),
      kind: "fixed",
      productId: "",
      quantity: 1,
    };
    updateForm("items", [...form.items, item]);
  };

  const addChoiceGroup = () => {
    const group: ComboChoiceGroup = {
      id: createId(),
      kind: "choice",
      title: "",
      titleAr: "",
      required: true,
      quantity: 1,
      options: [],
    };
    updateForm("items", [...form.items, group]);
  };

  const toggleItemKind = (itemId: string) => {
    setForm((current) => ({
      ...current,
      items: current.items.map((item) => {
        if (item.id !== itemId) return item;
        if (item.kind === "fixed") {
          const product = productsById.get(item.productId);
          return {
            id: item.id,
            kind: "choice",
            title: product?.name ?? "",
            titleAr: product?.nameAr ?? "",
            required: true,
            quantity: item.quantity ?? 1,
            options: item.productId
              ? [{ productId: item.productId, extraPrice: 0 }]
              : [],
          };
        }

        const firstOption = item.options[0];
        if (!firstOption) return item;
        return {
          id: item.id,
          kind: "fixed",
          productId: firstOption.productId,
          quantity: item.quantity ?? 1,
        };
      }),
    }));
  };

  const removeItem = (itemId: string) => {
    updateForm(
      "items",
      form.items.filter((item) => item.id !== itemId),
    );
  };

  const validate = () => {
    const nextErrors: string[] = [];
    if (!form.name.trim()) nextErrors.push("Enter a combo name.");
    if (!form.nameAr.trim()) nextErrors.push("Enter the Arabic combo name.");
    if (!Number.isFinite(price) || price <= 0) {
      nextErrors.push("Enter a combo price greater than zero.");
    }
    if (
      form.originalPrice &&
      (!Number.isFinite(originalPrice) || originalPrice < price)
    ) {
      nextErrors.push("The price before discount must be at least the combo price.");
    }
    if (form.items.length === 0) {
      nextErrors.push("Add at least one fixed product or choice group.");
    }

    form.items.forEach((item, index) => {
      if (item.kind === "fixed" && !item.productId) {
        nextErrors.push(`Choose a product for fixed item ${index + 1}.`);
      }
      if (item.kind === "choice") {
        if (!item.title.trim() || !item.titleAr.trim()) {
          nextErrors.push(`Enter both group titles for choice group ${index + 1}.`);
        }
        if (item.options.length < 2) {
          nextErrors.push(`Add at least two products to choice group ${index + 1}.`);
        }
      }
    });

    setErrors(nextErrors);
    return nextErrors.length === 0;
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!validate()) return;

    onSave({
      name: form.name.trim(),
      nameAr: form.nameAr.trim(),
      description: form.description.trim(),
      descriptionAr: form.descriptionAr.trim(),
      price,
      ...(form.originalPrice ? { originalPrice } : {}),
      type: form.type,
      items: form.items.map((item) =>
        item.kind === "fixed"
          ? item
          : {
              id: item.id,
              kind: item.kind,
              title: item.title,
              titleAr: item.titleAr,
              required: item.required,
              options: item.options,
            },
      ),
    });
    onOpenChange(false);
  };

  const addChoiceOption = (groupId: string, productId: string) => {
    if (!productId) return;
    updateItem(groupId, (item) =>
      item.kind === "choice"
        ? {
            ...item,
            options: [...item.options, { productId, extraPrice: 0 }],
          }
        : item,
    );
  };

  const setDropdownOpen = (dropdownId: string, isOpen: boolean) => {
    setOpenDropdownId((current) =>
      isOpen ? dropdownId : current === dropdownId ? null : current,
    );
  };

  return (
    <DialogContent
      showCloseButton={false}
      className="flex max-h-[calc(100vh-2rem)] w-[calc(100vw-2rem)] max-w-[640px] flex-col gap-0 overflow-hidden rounded-xl bg-white p-0 ring-0 outline-none sm:max-w-[640px]"
    >
      {openDropdownId !== null && (
        <div className="pointer-events-none fixed inset-0 z-60 bg-black/40" />
      )}
        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <header className="shrink-0 px-5 pt-5 pb-3 sm:px-6 sm:pt-6">
            <DialogTitle className="text-[20px] font-semibold tracking-[0.4px] text-[#111111]">
              {editingCombo ? "Edit combo" : "New combo"}
            </DialogTitle>
          </header>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 pb-5 sm:px-6">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Combo name" required>
                <Input
                  value={form.name}
                  onChange={(event) => updateForm("name", event.target.value)}
                  placeholder="e.g. Morning combo"
                  className={fieldClassName}
                />
              </Field>
              <Field label="Arabic name" required>
                <Input
                  dir="rtl"
                  value={form.nameAr}
                  onChange={(event) => updateForm("nameAr", event.target.value)}
                  placeholder="الاسم بالعربي"
                  className={fieldClassName}
                />
              </Field>
              <Field label="Description">
                <Input
                  value={form.description}
                  onChange={(event) =>
                    updateForm("description", event.target.value)
                  }
                  placeholder="e.g. Hot drink + festive dessert for the season"
                  className={fieldClassName}
                />
              </Field>
              <Field label="Arabic description">
                <Input
                  dir="rtl"
                  value={form.descriptionAr}
                  onChange={(event) =>
                    updateForm("descriptionAr", event.target.value)
                  }
                  placeholder="الوصف بالعربي"
                  className={fieldClassName}
                />
              </Field>
              <Field label="Combo Price (EGP)" required>
                <Input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={form.price}
                  onChange={(event) => updateForm("price", event.target.value)}
                  placeholder="450.00"
                  className={fieldClassName}
                />
              </Field>
              <Field label="Price before discount (EGP) (Optional)">
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.originalPrice}
                  onChange={(event) =>
                    updateForm("originalPrice", event.target.value)
                  }
                  placeholder="550.00"
                  className={fieldClassName}
                />
              </Field>
            </div>

            <div className="border-t border-[#E5E5E5] pt-4">
              <Field label="Combo type" required>
                <DropdownSelect
                  options={COMBO_TYPES}
                  selected={form.type}
                  onSelect={(type) => updateForm("type", type)}
                  onOpenChange={(open) => setDropdownOpen("combo-type", open)}
                  placeholder="Select combo type"
                  align="start"
                  className="h-9 rounded-[9px] px-3 py-1 text-[13px]"
                  contentClassName="z-80 rounded-[9px]"
                />
              </Field>
            </div>

            <section aria-label="Combo preview">
              <p className="mb-2 text-[11px] font-medium text-[#333333]">
                Preview in app
              </p>
              <div className="flex min-h-[230px] items-center justify-center rounded-xl bg-[#F5F2ED] p-4">
                <div className="w-[250px] overflow-hidden rounded-[14px] border border-[#E5E5E5] bg-white p-2 shadow-lg">
                  <div className="relative flex h-[108px] items-center justify-center overflow-hidden rounded-[10px]">
                    <ComboThemeArtwork type={form.type} />
                    {previewProducts.length > 0 ? (
                      <div className="relative z-10 flex items-center justify-center">
                        {previewProducts.map((entry, index) => (
                          <Fragment key={`${entry.product.id}-${index}`}>
                            <div
                              className={`relative z-10 flex size-[58px] shrink-0 items-center justify-center rounded-lg border-2 border-white bg-[#F5F0EB] shadow-md ${
                                index > 0 ? "-ml-2" : ""
                              }`}
                            >
                              {entry.product.imageUrl ? (
                                <img
                                  src={entry.product.imageUrl}
                                  alt=""
                                  className="size-full rounded-md object-cover"
                                />
                              ) : (
                                <ImageIcon className="size-7 text-[#8F6900]" />
                              )}
                              {entry.isCustomizable && (
                                <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-[#CACBD4] bg-white px-2 py-0.5 text-[8px] font-semibold text-[#333333]">
                                  Customizable
                                </span>
                              )}
                            </div>
                            {index < previewProducts.length - 1 && (
                              <span className="relative z-20 -ml-2 flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-white bg-[#6B5945] text-[14px] font-bold text-white">
                                +
                              </span>
                            )}
                          </Fragment>
                        ))}
                      </div>
                    ) : (
                      <ImageIcon className="relative z-10 size-8 text-white/75" />
                    )}
                    {form.originalPrice && originalPrice > price && (
                      <span className="absolute left-2 top-2 z-30 rounded-full bg-[#C90000] px-2.5 py-1 text-[9px] font-bold text-white">
                        Save EGP {formatSavings(originalPrice - price)}
                      </span>
                    )}
                    <ComboTypeBadge
                      type={form.type}
                      className="absolute right-2 top-2 z-30 scale-75 origin-top-right"
                    />
                  </div>
                  <p className="mt-2 truncate text-[11px] font-semibold text-[#333333]">
                    {form.name || "Combo name"}
                  </p>
                  <p className="line-clamp-2 min-h-7 text-[9px] text-[#8B8B8B]">
                    {form.description || "Combo description"}
                  </p>
                  <div className="mt-1 flex items-center gap-1">
                    <span className="text-[11px] font-bold text-[#333333]">
                      EGP {Number.isFinite(price) && price > 0 ? formatPrice(price) : "0.00"}
                    </span>
                    {form.originalPrice && originalPrice > price && (
                      <span className="text-[9px] text-[#8B8B8B] line-through">
                        EGP {formatPrice(originalPrice)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </section>

            <section>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-[14px] font-semibold text-[#28293D]">
                  What&apos;s in the combo?
                </h3>
                <span className="rounded-full border border-[#C7861E] px-2 py-0.5 text-[10px] font-semibold text-[#8F6900]">
                  {form.items.reduce(
                    (count, item) =>
                      count + (item.quantity ?? 1),
                    0,
                  )}{" "}
                  items
                </span>
              </div>

              <div className="space-y-3 rounded-xl border border-[#D5D5DC] bg-[#FAFAF7] p-3">
                {form.items.map((item) =>
                  item.kind === "fixed" ? (
                    <div
                      key={item.id}
                      className="rounded-lg border border-[#E5E5E5] bg-white p-3"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full border border-[#059B5A] bg-[#E2F4ED] px-2 py-0.5 text-[10px] font-semibold text-[#059B5A]">
                          Fixed
                        </span>
                        <DropdownSelect
                          options={productDropdownOptions}
                          selected={item.productId}
                          onSelect={(productId) =>
                            updateItem(item.id, (current) =>
                              current.kind === "fixed"
                                ? { ...current, productId }
                                : current,
                            )
                          }
                          onOpenChange={(open) =>
                            setDropdownOpen(`fixed-${item.id}`, open)
                          }
                          searchable
                          onSearchChange={onProductSearchChange}
                          isLoading={isLoadingProducts}
                          placeholder="Select a product"
                          align="start"
                          className="h-9 min-w-[140px] flex-1 rounded-[9px] px-3 py-1 text-[12px]"
                          contentClassName="z-80 rounded-[9px]"
                        />
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="icon-sm"
                            aria-label="Decrease quantity"
                            disabled={item.quantity <= 1}
                            onClick={() =>
                              updateItem(item.id, (current) =>
                                current.kind === "fixed"
                                  ? {
                                      ...current,
                                      quantity: Math.max(1, current.quantity - 1),
                                    }
                                  : current,
                              )
                            }
                          >
                            <Minus />
                          </Button>
                          <span className="min-w-5 text-center text-[12px]">
                            {item.quantity}
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon-sm"
                            aria-label="Increase quantity"
                            onClick={() =>
                              updateItem(item.id, (current) =>
                                current.kind === "fixed"
                                  ? { ...current, quantity: current.quantity + 1 }
                                  : current,
                              )
                            }
                          >
                            <Plus />
                          </Button>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Remove fixed product"
                          onClick={() => removeItem(item.id)}
                          className="text-[#C90000] hover:text-[#C90000]"
                        >
                          <Trash2 />
                        </Button>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleItemKind(item.id)}
                        className="mt-2 flex w-full items-center gap-2 text-left text-[11px] font-medium text-[#8F6900] hover:text-[#725400]"
                      >
                        <ArrowLeftRight className="size-4 shrink-0" />
                        Let the customer choose instead of this product
                      </button>
                    </div>
                  ) : (
                    <div
                      key={item.id}
                      className="space-y-3 rounded-lg border border-dashed border-[#B7A58B] bg-[#F5F2ED] p-3"
                    >
                      <div className="flex items-center gap-2">
                        <span className="rounded-full border border-[#C7861E] bg-[#FE9A001A] px-2 py-0.5 text-[10px] font-semibold text-[#C7861E]">
                          Customer picks one
                        </span>
                        <span className="flex-1" />
                        <Checkbox
                          checked={item.required}
                          onCheckedChange={(checked) =>
                            updateItem(item.id, (current) =>
                              current.kind === "choice"
                                ? { ...current, required: checked === true }
                                : current,
                            )
                          }
                          aria-label="Choice group required"
                        />
                        <span className="text-[11px] font-semibold text-[#28293D]">
                          Required
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Remove choice group"
                          onClick={() => removeItem(item.id)}
                          className="text-[#C90000] hover:text-[#C90000]"
                        >
                          <Trash2 />
                        </Button>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <Field label="English Group title" required>
                          <Input
                            value={item.title}
                            onChange={(event) =>
                              updateItem(item.id, (current) =>
                                current.kind === "choice"
                                  ? { ...current, title: event.target.value }
                                  : current,
                              )
                            }
                            placeholder="Choose your coffee"
                            className={fieldClassName}
                          />
                        </Field>
                        <Field label="Arabic group title" required>
                          <Input
                            dir="rtl"
                            value={item.titleAr}
                            onChange={(event) =>
                              updateItem(item.id, (current) =>
                                current.kind === "choice"
                                  ? { ...current, titleAr: event.target.value }
                                  : current,
                              )
                            }
                            placeholder="اختار قهوتك"
                            className={fieldClassName}
                          />
                        </Field>
                      </div>

                      <div className="space-y-2">
                        {item.options.map((option) => {
                          const product = productsById.get(option.productId);
                          return (
                            <div
                              key={option.productId}
                              className="flex items-center gap-2 rounded-lg border border-[#E5E5E5] bg-white p-2"
                            >
                              {product?.imageUrl ? (
                                <img
                                  src={product.imageUrl}
                                  alt=""
                                  className="size-9 shrink-0 rounded-md object-cover"
                                />
                              ) : (
                                <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-[#F5F0EB]">
                                  <ImageIcon className="size-4 text-[#8B8B8B]" />
                                </span>
                              )}
                              <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-[#333333]">
                                {product?.name ?? "Product"}
                                <span className="ml-1 font-normal text-[#8B8B8B]">
                                  EGP {formatPrice(product?.price ?? 0)}
                                </span>
                              </span>
                              <Input
                                aria-label={`Extra price for ${product?.name ?? "product"}`}
                                type="number"
                                min="0"
                                step="0.01"
                                value={option.extraPrice}
                                onChange={(event) => {
                                  const extraPrice = Number(event.target.value);
                                  updateItem(item.id, (current) =>
                                    current.kind === "choice"
                                      ? {
                                          ...current,
                                          options: current.options.map((entry) =>
                                            entry.productId === option.productId
                                              ? { ...entry, extraPrice }
                                              : entry,
                                          ),
                                        }
                                      : current,
                                  );
                                }}
                                className="h-8 w-[78px] px-2 text-center text-[10px]"
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Remove ${product?.name ?? "product"}`}
                                onClick={() =>
                                  updateItem(item.id, (current) =>
                                    current.kind === "choice"
                                      ? {
                                          ...current,
                                          options: current.options.filter(
                                            (entry) =>
                                              entry.productId !== option.productId,
                                          ),
                                        }
                                      : current,
                                  )
                                }
                                className="text-[#C90000] hover:text-[#C90000]"
                              >
                                <Trash2 />
                              </Button>
                            </div>
                          );
                        })}

                        <Field label="Add options">
                          <DropdownSelect
                            options={productDropdownOptions.filter(
                              (option) =>
                                !item.options.some(
                                  (selected) =>
                                    selected.productId === option.value,
                                ),
                            )}
                            selected=""
                            onSelect={(productId) =>
                              addChoiceOption(item.id, productId)
                            }
                            onOpenChange={(open) =>
                              setDropdownOpen(`choice-${item.id}`, open)
                            }
                            searchable
                            onSearchChange={onProductSearchChange}
                            isLoading={isLoadingProducts}
                            placeholder="Add a product to the options..."
                            align="start"
                            className="h-9 w-full rounded-[9px] px-3 py-1 text-[12px]"
                            contentClassName="z-80 rounded-[9px]"
                          />
                        </Field>
                        <p className="text-[10px] font-medium text-[#737373]">
                          Add at least two products so the customer can choose.
                          Extra price is added on top of the combo price.
                        </p>
                        <button
                          type="button"
                          onClick={() => toggleItemKind(item.id)}
                          disabled={item.options.length === 0}
                          className="flex w-full items-center gap-2 text-left text-[11px] font-medium text-[#8F6900] hover:text-[#725400] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <ArrowLeftRight className="size-4 shrink-0" />
                          {item.options.length > 1
                            ? "Use the first option as a fixed product"
                            : "Make this a fixed product"}
                        </button>
                      </div>
                    </div>
                  ),
                )}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={addFixedItem}
                    className="h-10 text-[12px] font-semibold text-[#8F6900] hover:bg-[#F5F0EA]"
                  >
                    <Plus />
                    Fixed product
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={addChoiceGroup}
                    className="h-10 border-[#8F6900] text-[12px] font-semibold text-[#8F6900] hover:bg-[#F5F0EA]"
                  >
                    <Plus />
                    Choice (customer picks one)
                  </Button>
                </div>
              </div>
            </section>

            {errors.length > 0 && (
              <ul
                role="alert"
                className="list-inside list-disc rounded-lg border border-[#C90000]/30 bg-[#C90000]/5 px-3 py-2 text-[11px] text-[#C90000]"
              >
                {errors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            )}
          </div>

          <footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-[#E5E5E5] px-5 py-4 sm:flex-row sm:justify-end sm:gap-3 sm:px-6">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="h-10 rounded-[5px] border-[#8F6900] px-5 text-[13px] font-semibold text-[#8F6900] hover:bg-[#F5F0EA]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="h-10 rounded-[5px] bg-[#8F6900] px-5 text-[13px] font-semibold text-white hover:bg-[#725400]"
            >
              {editingCombo ? "Save changes" : "Create combo"}
            </Button>
          </footer>
        </form>
    </DialogContent>
  );
};

const CreateComboDialog = (props: CreateComboDialogProps) => (
  <Dialog open={props.isOpen} onOpenChange={props.onOpenChange}>
    {props.isOpen && (
      <ComboDialogContent
        key={props.editingCombo?.id ?? "new-combo"}
        onOpenChange={props.onOpenChange}
        products={props.products}
        isLoadingProducts={props.isLoadingProducts}
        onProductSearchChange={props.onProductSearchChange}
        onSave={props.onSave}
        editingCombo={props.editingCombo}
      />
    )}
  </Dialog>
);

export default CreateComboDialog;
