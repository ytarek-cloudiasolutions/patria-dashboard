import type { Offer } from "../types";
import type { OfferRecordV3 } from "../store/offerTypes";

export const formatDateString = (value: string): string => {
  if (!value) return "";
  try {
    const d = new Date(value);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  } catch {
    return "";
  }
};

export const formatPeriodFromDates = (start: string, end: string): string => {
  const startLabel = formatDateString(start);
  const endLabel = formatDateString(end);
  if (!startLabel && !endLabel) return "—";
  let year = "";
  try {
    const d = new Date(end || start);
    if (!isNaN(d.getTime())) {
      year = `, ${d.getFullYear()}`;
    }
  } catch {}
  return `${startLabel} - ${endLabel}${year}`;
};

export const mapOffer = (offer: OfferRecordV3): Offer => {
  const productIds = (offer.productIds || [])
    .map((product) =>
      typeof product === "string" ? product : product._id ?? product.id ?? "",
    )
    .filter(Boolean);
  const firstProduct = offer.productIds?.find(
    (product) => typeof product !== "string",
  );
  const isBanner = offer.isBanner === true;

  return {
    id: offer._id,
    offerStatus: (offer.status || "").toLowerCase() === "active",
    offerTitle: offer.name,
    offerDescription: offer.description || "",
    offerPercentage: offer.discountValue,
    discountType: offer.discountType,
    offerValidPeriod:
      isBanner && offer.releaseDate
        ? formatDateString(offer.releaseDate)
        : formatPeriodFromDates(offer.startDate, offer.endDate),
    numberOfProducts: productIds.length,
    offerImage: offer.bannerImage || offer.image || undefined,
    startDate: offer.startDate,
    endDate: offer.endDate,
    code: offer.code || "",
    usageLimit: offer.usageLimit ?? null,
    minOrderAmount: offer.minOrderAmount ?? null,
    claimsCount: offer.claimsCount ?? 0,
    productIds,
    isBanner,
    releaseDate: offer.releaseDate ?? undefined,
    productId: productIds.length === 1 ? productIds[0] : undefined,
    productName:
      firstProduct && typeof firstProduct !== "string"
        ? firstProduct.name
        : undefined,
    offerType: offer.offerType || "standard",
  };
};

export const mapOffers = (offers: OfferRecordV3[]): Offer[] => {
  return offers.map(mapOffer);
};
