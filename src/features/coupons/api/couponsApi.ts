import { api } from "@/config/api";
import type { DiscountType } from "../types";

export interface CouponRecord {
  _id: string;
  code: string;
  discountType: DiscountType;
  discountValue: number;
  minOrderAmount?: number;
  maxUses?: number | null;
  usedCount?: number;
  startDate?: string | null;
  expiryDate?: string | null;
  isActive: boolean;
}

export interface CouponWriteRequest {
  code: string;
  discountType: DiscountType;
  discountValue: number;
  minOrderAmount?: number;
  maxUses?: number | null;
  startDate?: string | null;
  expiryDate?: string | null;
  isActive?: boolean;
}

interface CouponResponse {
  coupon: CouponRecord;
}

interface GetCouponsResponse {
  data: CouponRecord[];
  pagination: {
    totalPages: number;
  };
}

const getCouponsPage = async (page: number, limit: number) => {
  const response = await api.get<GetCouponsResponse>("/coupons", {
    params: { page, limit },
  });
  const { data, pagination } = response.data ?? {};
  if (
    !Array.isArray(data) ||
    !Number.isInteger(pagination?.totalPages) ||
    pagination.totalPages < 0
  ) {
    throw new Error("Coupons response did not contain valid pagination data");
  }
  return { data, totalPages: pagination.totalPages };
};

const requireCoupon = (response: CouponResponse, action: string) => {
  if (!response?.coupon || typeof response.coupon._id !== "string") {
    throw new Error(`Coupon ${action} response did not contain a coupon`);
  }
  return response.coupon;
};

export const couponsApi = {
  getAll: async (): Promise<CouponRecord[]> => {
    const limit = 100;
    const firstPage = await getCouponsPage(1, limit);
    const coupons = [...firstPage.data];
    for (let page = 2; page <= firstPage.totalPages; page += 1) {
      const nextPage = await getCouponsPage(page, limit);
      coupons.push(...nextPage.data);
    }
    return coupons;
  },

  create: async (data: CouponWriteRequest): Promise<CouponRecord> => {
    const response = await api.post<CouponResponse>("/coupons", data);
    return requireCoupon(response.data, "create");
  },

  update: async (
    id: string,
    data: CouponWriteRequest,
  ): Promise<CouponRecord> => {
    const response = await api.put<CouponResponse>(`/coupons/${id}`, data);
    return requireCoupon(response.data, "update");
  },

  delete: async (id: string): Promise<void> => {
    await api.delete(`/coupons/${id}`);
  },
};
