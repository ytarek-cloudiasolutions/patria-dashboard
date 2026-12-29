import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { api } from "@/config/api";

import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/shared/components/ui/dialog";
import { Separator } from "@/shared/components/ui/separator";
import DefaultButton from "@/shared/components/DefaultButton";
import { useTranslation } from "@/shared/i18n/useTranslation";
import type { CartLineItem, CustomerAddress, CustomerLookup, DeliveryZone, Order, ProductOption } from "../types";
import { CUSTOMER_DIRECTORY } from "../data";
import { cartSubtotal, cartToOrderItems, formatCurrency } from "../utils";
import {
  paymentDeliveryFee,
  paymentMethodLabel,
  useOrderPayment,
} from "../useOrderPayment";
import OrderWizardStepper from "./OrderWizardStepper";
import CallCustomerStep from "./CallCustomerStep";
import OrderProductsStep from "./OrderProductsStep";
import OrderPaymentStep from "./OrderPaymentStep";

// Same shape already used by NewReservationDialog/AddDriverDialog — this
// Call Order customer phone field previously had no format check at all,
// only a "required, non-empty" one.
const PHONE_REGEX = /^(\d{11}|\+\d{10,14})$/;

interface NewCallOrderDialogProps {
  open: boolean;
  productOptions: ProductOption[];
  deliveryZones: DeliveryZone[];
  onOpenChange: (open: boolean) => void;
  onCreateOrder: (order: Order) => void;
  isCreatingOrder?: boolean;
  onSearchProducts?: (search: string) => void;
}

const NewCallOrderDialog = ({
  open,
  productOptions,
  deliveryZones,
  onOpenChange,
  onCreateOrder,
  isCreatingOrder = false,
  onSearchProducts,
}: NewCallOrderDialogProps) => {
  const { t, dir } = useTranslation();
  const [step, setStep] = useState(0);

  const [phoneQuery, setPhoneQuery] = useState("");
  const [searched, setSearched] = useState(false);
  const [existing, setExisting] = useState<CustomerLookup | null>(null);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [zoneId, setZoneId] = useState("");
  const [isZoneMenuOpen, setIsZoneMenuOpen] = useState(false);

  const [cart, setCart] = useState<CartLineItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const payment = useOrderPayment("40");

  const subtotal = cartSubtotal(cart);
  const previewItems = useMemo(
    () => cart.map((line) => ({ price: line.unitPrice, quantity: line.quantity })),
    [cart],
  );
  const tax = payment.preview?.tax ?? 0;
  const total = payment.preview?.total ?? subtotal + paymentDeliveryFee(payment);

  const matchZoneForAddress = (addr: CustomerAddress, zones: DeliveryZone[]): string => {
    if (zones.length === 0) return "";
    const matchedZone = zones.find((z) => {
      if (!z) return false;
      const zId = String(z.id || (z as any)._id || "").trim();
      const addrZoneId = String(
        addr.zoneId || (addr as any)._zoneId || (addr as any).locationId || ""
      ).trim();

      if (zId && addrZoneId && zId === addrZoneId) return true;

      const zName = (z.name || "").toLowerCase().trim();
      const addrZone = (addr.zone || "").toLowerCase().trim();
      const addrArea = (addr.area || "").toLowerCase().trim();
      const addrCity = (addr.city || "").toLowerCase().trim();

      if (!zName) return false;
      if (addrZone && (zName === addrZone || addrZone.includes(zName) || zName.includes(addrZone))) {
        return true;
      }
      if (addrArea && (zName === addrArea || addrArea.includes(zName) || zName.includes(addrArea))) {
        return true;
      }
      if (addrCity && (zName === addrCity || addrCity.includes(zName) || zName.includes(addrCity))) {
        return true;
      }
      return false;
    });

    return matchedZone ? matchedZone.id : zones[0]?.id || "";
  };

  const formatAddressDetails = (addr: CustomerAddress): string => {
    if (addr.details) return addr.details;
    const parts = [
      addr.buildingName ? `Building ${addr.buildingName}` : "",
      addr.street ? `Street ${addr.street}` : "",
      addr.floor ? `Floor ${addr.floor}` : "",
      addr.apartmentNo ? `Apt ${addr.apartmentNo}` : "",
      addr.area || addr.zone || "",
    ].filter(Boolean);
    return parts.length > 0 ? parts.join(", ") : addr.label || "";
  };

  const resetAll = () => {
    setStep(0);
    setPhoneQuery("");
    setSearched(false);
    setExisting(null);
    setSelectedAddressId(null);
    setName("");
    setPhone("");
    setAddress("");
    setZoneId("");
    setCart([]);
    payment.reset();
    setIsSearching(false);
  };

  useEffect(() => {
    if (!open) resetAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Auto-match zone whenever deliveryZones load or address is set
  useEffect(() => {
    if (!zoneId && deliveryZones.length > 0 && address) {
      const addrStr = address.toLowerCase();
      const matchedZone = deliveryZones.find((z) => {
        const zName = (z.name || "").toLowerCase().trim();
        return zName && addrStr.includes(zName);
      });
      if (matchedZone) {
        handleZoneChange(matchedZone.id);
      }
    }
  }, [deliveryZones, address, zoneId]);

  const handleSearch = async () => {
    const normalized = phoneQuery.replace(/\s/g, "");
    if (!normalized) return;

    setIsSearching(true);
    setSearched(true);
    try {
      let customer: any = null;
      try {
        const response = await api.get(`/customers/by-phone/${normalized}`);
        customer = response.data?.customer || response.data;
      } catch {
        customer = CUSTOMER_DIRECTORY[normalized] || null;
      }

      if (!customer && CUSTOMER_DIRECTORY[normalized]) {
        customer = CUSTOMER_DIRECTORY[normalized];
      }

      if (customer) {
        const rawAddresses = Array.isArray(customer.addresses)
          ? customer.addresses
          : [];

        const addresses: CustomerAddress[] = rawAddresses.map((a: any, idx: number) => ({
          _id: a._id || a.id || `addr-${idx}`,
          id: a.id || a._id || `addr-${idx}`,
          label: a.label || "Home",
          area: a.area || "",
          zone: a.zone || a.area || "",
          zoneId: a.zoneId || a._zoneId || a.locationId || "",
          buildingName: a.buildingName || a.building || "",
          apartmentNo: a.apartmentNo || a.apartment || "",
          floor: a.floor ? String(a.floor) : "",
          street: a.street || "",
          city: a.city || "",
          phone: a.phone || "",
          isDefault: Boolean(a.isDefault),
          source: a.source || "App",
          details: a.details || a.address || "",
        }));

        const defaultAddr =
          addresses.find((a) => a.isDefault) || addresses[0] || null;

        const defaultFormatted = defaultAddr ? formatAddressDetails(defaultAddr) : "";
        const lastAddressStr = customer.lastAddress || defaultFormatted;

        const foundCustomer: CustomerLookup = {
          id: customer._id || customer.id || customer.customerId,
          name: customer.name || "",
          phone: customer.phone || normalized,
          lastAddress: lastAddressStr,
          tier: customer.tier || "bronze",
          addresses,
        };

        setExisting(foundCustomer);
        setName(customer.name || "");
        setPhone(customer.phone || normalized);

        if (defaultAddr) {
          setSelectedAddressId(defaultAddr._id || defaultAddr.id || "");
          setAddress(defaultFormatted);
          const matchedZoneId = matchZoneForAddress(defaultAddr, deliveryZones);
          if (matchedZoneId) {
            handleZoneChange(matchedZoneId);
          } else if (deliveryZones.length > 0) {
            handleZoneChange(deliveryZones[0].id);
          } else {
            setZoneId("");
          }
        } else if (lastAddressStr) {
          setSelectedAddressId(null);
          setAddress(lastAddressStr);
          const matchedZone = deliveryZones.find((z) => {
            const zn = (z.name || "").toLowerCase().trim();
            return zn && lastAddressStr.toLowerCase().includes(zn);
          });
          if (matchedZone) {
            handleZoneChange(matchedZone.id);
          } else if (deliveryZones.length > 0) {
            handleZoneChange(deliveryZones[0].id);
          } else {
            setZoneId("");
          }
        } else {
          setSelectedAddressId(null);
          setAddress("");
          setZoneId("");
        }
      } else {
        setExisting(null);
        setSelectedAddressId(null);
        setPhone(phoneQuery);
        setName("");
        setAddress("");
        setZoneId("");
      }
    } catch (err) {
      console.error("Customer lookup failed:", err);
      setExisting(null);
      setSelectedAddressId(null);
      setPhone(phoneQuery);
      setName("");
      setAddress("");
      setZoneId("");
    } finally {
      setIsSearching(false);
    }
  };

  const handleSelectAddress = (addr: CustomerAddress) => {
    const id = addr._id || addr.id || "";
    setSelectedAddressId(id);
    const formatted = formatAddressDetails(addr);
    setAddress(formatted);
    if (formatted.trim()) {
      setCustomerErrors((prev) => ({ ...prev, address: "" }));
    }

    const matchedZoneId = matchZoneForAddress(addr, deliveryZones);
    if (matchedZoneId) {
      handleZoneChange(matchedZoneId);
      setCustomerErrors((prev) => ({ ...prev, zone: "" }));
    }
  };

  const handleUseDifferentAddress = () => {
    setSelectedAddressId(null);
    setAddress("");
    setZoneId("");
  };

  const handleUseDifferentNumber = () => {
    setPhone("");
  };

  const handleRetrieveCustomerNumber = () => {
    if (existing?.phone) {
      setPhone(existing.phone);
      setCustomerErrors((prev) => ({ ...prev, phone: "" }));
    }
  };

  const handleZoneChange = (id: string) => {
    setZoneId(id);
    const zone = deliveryZones.find((item) => item.id === id);
    if (zone) payment.setDeliveryFee(String(zone.deliveryFee));
  };

  const handleCreate = () => {
    const now = new Date();
    const zone = deliveryZones.find((item) => item.id === zoneId);

    onCreateOrder({
      id: `CALL-${now.getTime().toString().slice(-6)}`,
      customerId: existing?.id,
      customerName: name.trim() || "Call Customer",
      customerPhone: phone.trim() || phoneQuery.trim() || "—",
      address: address.trim() || "—",
      zone: zone?.name,
      date: now.toLocaleDateString("en-US"),
      time: now.toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
      }),
      subtotal,
      discount: payment.preview?.discountAmount ?? 0,
      discountType: payment.preview?.discountType ?? undefined,
      discountValue: payment.preview?.discountValue || undefined,
      discountCode: payment.discountCode.trim() || undefined,
      deliveryFee: paymentDeliveryFee(payment),
      tax,
      total,
      status: "Pending",
      category: "Meals",
      source: "call",
      type: "delivery",
      paymentMethod: paymentMethodLabel(payment),
      paymentState: "Waiting for payment",
      items: cartToOrderItems(cart),
    });
  };

  const [customerErrors, setCustomerErrors] = useState<Record<string, string>>({});
  const [cartError, setCartError] = useState<string>("");
  const [paymentErrors, setPaymentErrors] = useState<Record<string, string>>({});

  const handleStep0Next = () => {
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = t("Customer Name is required");
    if (!phone.trim()) {
      errs.phone = t("Phone Number is required");
    } else if (!PHONE_REGEX.test(phone.trim())) {
      errs.phone = t("Enter a valid phone number (11 digits, or + and 10-14 digits for international)");
    }
    if (!address.trim()) errs.address = t("Detailed address is required");
    if (!zoneId.trim()) errs.zone = t("Zone is required");

    setCustomerErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setStep(1);
  };

  const handleStep1Next = () => {
    if (cart.length === 0) {
      setCartError(t("Please add at least one product to cart"));
      return;
    }
    setCartError("");
    setStep(2);
    void payment.refreshPreview(previewItems);
  };

  const handleStep2Submit = () => {
    const errs: Record<string, string> = {};
    if (payment.paymentMethod === "Mix") {
      if (!payment.cashAmount.trim()) errs.cashAmount = t("Cash Amount is required");
      if (!payment.visaAmount.trim()) errs.visaAmount = t("Visa Amount is required");
    }
    setPaymentErrors(errs);
    if (Object.keys(errs).length > 0) return;
    handleCreate();
  };

  const primaryButton = () => {
    if (step === 0) {
      return {
        buttonText: t("Next Add Products"),
        onClick: handleStep0Next,
        disabled: false,
        className: "bg-primary text-white cursor-pointer h-[56px] px-[30px] rounded-[5px]",
      };
    }
    if (step === 1) {
      return {
        buttonText: `${t("Add products to cart")} ${formatCurrency(subtotal)}`,
        onClick: handleStep1Next,
        disabled: false,
        className: "bg-primary text-white cursor-pointer h-[56px] px-[30px] rounded-[5px]",
      };
    }
    return {
      buttonText: isCreatingOrder ? t("Creating...") : t("Create Order"),
      onClick: handleStep2Submit,
      disabled: isCreatingOrder,
      className: "bg-primary text-white cursor-pointer h-[56px] px-[30px] rounded-[5px]",
    };
  };

  const primary = primaryButton();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[calc(100vh-2rem)] w-[calc(100vw-2rem)] max-w-[calc(100vw-2rem)] overflow-hidden rounded-[12px] border border-[#CACBD4] bg-white p-0 ring-0 shadow-[0px_4px_6px_-4px_rgba(0,0,0,0.10),0px_10px_15px_-3px_rgba(0,0,0,0.10)] sm:max-w-[991px]"
      >
        {isZoneMenuOpen && (
          <div className="pointer-events-none fixed inset-0 z-60 bg-black/40" />
        )}

        <div className="flex max-h-[calc(100vh-2rem)] w-full min-w-0 flex-col">
          {/* Header + stepper */}
          <div className="px-6 pt-8 w-full min-w-0">
            <DialogTitle className="text-[24px] font-semibold tracking-[0.48px] text-black">
              {t("New Call Order")}
            </DialogTitle>
            <div className="mt-6 w-full min-w-0">
              <OrderWizardStepper
                steps={[
                  t("Customer Information"),
                  t("Add Products"),
                  t("Payment Method"),
                ]}
                current={step}
                onStepClick={(targetStep) => {
                  if (targetStep > 0) {
                    const errs: Record<string, string> = {};
                    if (!name.trim()) errs.name = t("Customer Name is required");
                    if (!phone.trim()) {
                      errs.phone = t("Phone Number is required");
                    } else if (!PHONE_REGEX.test(phone.trim())) {
                      errs.phone = t("Enter a valid phone number (11 digits, or + and 10-14 digits for international)");
                    }
                    if (!address.trim()) errs.address = t("Detailed address is required");
                    if (!zoneId.trim()) errs.zone = t("Zone is required");
                    if (Object.keys(errs).length > 0) {
                      setCustomerErrors(errs);
                      setStep(0);
                      return;
                    }
                  }
                  if (targetStep > 1 && cart.length === 0) {
                    setCartError(t("Please add at least one product to cart"));
                    setStep(1);
                    return;
                  }
                  setStep(targetStep);
                }}
              />
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto px-6 py-6 w-full min-w-0">
            {step === 0 && (
              <CallCustomerStep
                phoneQuery={phoneQuery}
                onPhoneQueryChange={setPhoneQuery}
                onSearch={handleSearch}
                searched={searched}
                existing={existing}
                selectedAddressId={selectedAddressId}
                onSelectAddress={handleSelectAddress}
                onUseDifferentAddress={handleUseDifferentAddress}
                onUseDifferentNumber={handleUseDifferentNumber}
                onRetrieveCustomerNumber={handleRetrieveCustomerNumber}
                name={name}
                onNameChange={(val) => {
                  setName(val);
                  if (val.trim()) setCustomerErrors((prev) => ({ ...prev, name: "" }));
                }}
                phone={phone}
                onPhoneChange={(val) => {
                  setPhone(val);
                  if (val.trim()) setCustomerErrors((prev) => ({ ...prev, phone: "" }));
                }}
                address={address}
                onAddressChange={(val) => {
                  setAddress(val);
                  setSelectedAddressId(null);
                  if (val.trim()) setCustomerErrors((prev) => ({ ...prev, address: "" }));
                }}
                zoneId={zoneId}
                onZoneChange={(val) => {
                  handleZoneChange(val);
                  if (val.trim()) setCustomerErrors((prev) => ({ ...prev, zone: "" }));
                }}
                onZoneMenuOpenChange={setIsZoneMenuOpen}
                deliveryZones={deliveryZones}
                isSearching={isSearching}
                errors={customerErrors}
              />
            )}
            {step === 1 && (
              <OrderProductsStep
                productOptions={productOptions}
                cart={cart}
                onCartChange={(newCart) => {
                  setCart(newCart);
                  if (newCart.length > 0) setCartError("");
                }}
                onSearchProducts={onSearchProducts}
                cartError={cartError}
              />
            )}
            {step === 2 && (
              <OrderPaymentStep
                payment={payment}
                subtotal={subtotal}
                items={previewItems}
                errors={paymentErrors}
              />
            )}
          </div>

          {/* Footer */}
          <div className="bg-white px-6 pb-6 pt-4 w-full min-w-0">
            <Separator className="mb-6 bg-[#CACBD4]" />
            <div className="flex justify-between items-center gap-4 w-full min-w-0">
              <div>
                {step > 0 && (
                  <button
                    type="button"
                    onClick={() => setStep((prev) => prev - 1)}
                    className="flex h-[56px] items-center gap-2 text-[16px] font-semibold text-primary cursor-pointer shrink-0"
                  >
                    {dir === "rtl" ? (
                      <ArrowRight size={18} className="text-primary" />
                    ) : (
                      <ArrowLeft size={18} className="text-primary" />
                    )}
                    {t("Back")}
                  </button>
                )}
              </div>
              <div className="flex items-center gap-4 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  className="h-[56px] shrink-0 rounded-[5px] border border-primary px-[30px] py-4 text-[16px] font-semibold text-primary cursor-pointer"
                >
                  {t("Cancel")}
                </button>
                <button
                  type="button"
                  onClick={primary.onClick}
                  disabled={primary.disabled}
                  className={`${primary.className} shrink-0 disabled:cursor-not-allowed disabled:opacity-60`}
                >
                  {primary.buttonText}
                </button>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default NewCallOrderDialog;
