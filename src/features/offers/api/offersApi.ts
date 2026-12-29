import { api } from "@/config/api";
import { OFFER_ENDPOINTS } from "../constants/offerConstants";
import type {
  GetOffersRequest,
  GetOffersResponse,
  OfferRecordV3,
  OfferWriteRequest,
} from "../store/offerTypes";

export interface OfferWriteResponse {
  offer: OfferRecordV3;
}

export interface WhatsAppBroadcastResponse {
  sent: number;
  total: number;
  results: Array<{
    phone: string;
    success: boolean;
    error?: string;
  }>;
}

export const getOffers = async (params?: GetOffersRequest) => {
  const response = await api.get<GetOffersResponse>(
    OFFER_ENDPOINTS.OFFERS,
    { params: { page: params?.page ?? 1, limit: params?.limit ?? 10 } },
  );
  if (
    !Array.isArray(response.data?.data) ||
    !response.data.pagination ||
    !Number.isInteger(response.data.pagination.totalPages) ||
    response.data.pagination.totalPages < 0 ||
    response.data.data.some((offer) => typeof offer?._id !== "string")
  ) {
    throw new Error("Offers response did not contain an offers list");
  }
  return response.data;
};

export const getAllOffers = async (
  params?: Omit<GetOffersRequest, "page">,
): Promise<GetOffersResponse> => {
  const limit = params?.limit ?? 100;
  const firstPage = await getOffers({ ...params, page: 1, limit });
  const offers = [...firstPage.data];
  const totalPages = Math.max(1, firstPage.pagination.totalPages);
  for (let page = 2; page <= totalPages; page += 1) {
    const response = await getOffers({ ...params, page, limit });
    if (!Array.isArray(response.data)) {
      throw new Error(`Offers response for page ${page} was invalid`);
    }
    offers.push(...response.data);
  }

  return { ...firstPage, data: offers };
};

export const createOffer = async (data: OfferWriteRequest) => {
  const isFormData = data instanceof FormData;
  const response = await api.post<OfferWriteResponse>(
    OFFER_ENDPOINTS.OFFERS,
    data,
    isFormData ? { headers: { "Content-Type": "multipart/form-data" } } : undefined,
  );
  if (typeof response.data?.offer?._id !== "string") {
    throw new Error("Offer create response did not contain an offer");
  }
  return response.data;
};

export const updateOffer = async (id: string, data: OfferWriteRequest) => {
  const isFormData = data instanceof FormData;
  const response = await api.put<OfferWriteResponse>(
    OFFER_ENDPOINTS.OFFER_BY_ID(id),
    data,
    isFormData ? { headers: { "Content-Type": "multipart/form-data" } } : undefined,
  );
  if (typeof response.data?.offer?._id !== "string") {
    throw new Error("Offer update response did not contain an offer");
  }
  return response.data;
};

export const deleteOffer = async (id: string) => {
  const response = await api.delete<{ message: string }>(
    OFFER_ENDPOINTS.OFFER_BY_ID(id),
  );
  return response.data;
};

export const toggleOfferStatus = async (id: string) => {
  const response = await api.patch<OfferWriteResponse>(
    OFFER_ENDPOINTS.TOGGLE(id),
  );
  if (typeof response.data?.offer?._id !== "string") {
    throw new Error("Offer status response did not contain an offer");
  }
  return response.data;
};

export interface SendWhatsAppBroadcastRequest {
  phones: string[];
  message: string;
  /** Base64 data URL (e.g. "data:image/png;base64,...") — optional. */
  image?: string;
}

export const sendWhatsAppBroadcast = async (
  data: SendWhatsAppBroadcastRequest,
): Promise<WhatsAppBroadcastResponse> => {
  const response = await api.post<WhatsAppBroadcastResponse>(
    "/whatsapp/send",
    data,
  );
  if (
    typeof response.data?.sent !== "number" ||
    typeof response.data?.total !== "number" ||
    !Array.isArray(response.data?.results)
  ) {
    throw new Error("WhatsApp broadcast response did not contain delivery results");
  }
  return response.data;
};

export const offersApi = {
  getOffers,
  getAllOffers,
  createOffer,
  updateOffer,
  deleteOffer,
  toggleOfferStatus,
  sendWhatsAppBroadcast,
};
export default offersApi;
