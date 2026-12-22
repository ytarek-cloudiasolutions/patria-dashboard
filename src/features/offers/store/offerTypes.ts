import type { Offer, OfferType } from "../types";

export interface OfferProductReference {
  _id?: string;
  id?: string;
  name?: string;
}

export interface OfferRecordV3 {
  _id: string;
  name: string;
  description?: string;
  discountType: "percentage" | "fixed";
  discountValue: number;
  minOrderAmount?: number;
  usageLimit?: number;
  startDate: string;
  endDate: string;
  productIds?: Array<string | OfferProductReference>;
  bannerImage?: string | null;
  image?: string | null;
  isBanner?: boolean;
  offerType?: OfferType;
  releaseDate?: string | null;
  code?: string | null;
  status?: "active" | "inactive";
  claimsCount?: number;
}

export interface GetOffersRequest {
  page?: number;
  limit?: number;
}

export interface GetOffersResponse {
  data: OfferRecordV3[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
}

export interface CreateOfferRequest {
  name: string;
  description?: string;
  discountType: "percentage" | "fixed";
  discountValue: number;
  startDate: string;
  endDate: string;
  status?: "active" | "inactive" | "Active" | "Inactive";
  productIds?: string[];
  image?: string | null;
  code?: string | null;
  usageLimit?: number | null;
  minOrderAmount?: number | null;
  isBanner?: boolean;
  releaseDate?: string | null;
  offerType?: OfferType;
}

export type OfferWriteRequest = CreateOfferRequest | FormData;

export type OffersOperation = "fetch" | "create" | "update" | "delete" | "toggle";

export interface OffersLoadingState {
  fetch: boolean;
  create: boolean;
  update: boolean;
  delete: boolean;
  toggle: boolean;
}

export interface OffersErrorState {
  fetch: string | null;
  create: string | null;
  update: string | null;
  delete: string | null;
  toggle: string | null;
}

export interface OffersState {
  offers: Offer[];
  pagination: GetOffersResponse["pagination"] | null;
  loading: OffersLoadingState;
  errors: OffersErrorState;
  successMessage: string | null;
}

export interface OfferWriteSuccessPayload {
  offer: OfferRecordV3;
  message?: string;
}

export interface UpdateOfferRequestPayload {
  id: string;
  data: OfferWriteRequest;
}
