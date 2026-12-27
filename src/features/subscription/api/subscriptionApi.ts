import { api } from "@/config/api";
import { getAllCustomers } from "@/features/customers/api/customersApi";
import { getAllProducts } from "@/features/products/api/productsApi";
import { SUBSCRIPTION_ENDPOINTS } from "../constants/subscriptionConstants";
import type {
  GetSubscriptionsRequest,
  GetSubscriptionsResponse,
  CreateSubscriptionRequest,
  SubscriptionStats,
} from "../store/subscriptionTypes";

export const getSubscriptions = async (
  params?: GetSubscriptionsRequest,
): Promise<GetSubscriptionsResponse> => {
  const limit = params?.limit ?? 100;
  const first = await api.get<GetSubscriptionsResponse>(
    SUBSCRIPTION_ENDPOINTS.SUBSCRIPTIONS,
    { params: { ...params, page: params?.page ?? 1, limit } },
  );
  const subscriptions = Array.isArray(first.data.data) ? [...first.data.data] : [];
  const totalPages = params?.page
    ? 1
    : Math.max(1, Number(first.data.pagination?.totalPages) || 1);

  for (let page = 2; page <= totalPages; page += 1) {
    const response = await api.get<GetSubscriptionsResponse>(
      SUBSCRIPTION_ENDPOINTS.SUBSCRIPTIONS,
      { params: { ...params, page, limit } },
    );
    if (Array.isArray(response.data.data)) subscriptions.push(...response.data.data);
  }

  return { ...first.data, data: subscriptions };
};

export const createSubscription = async (data: CreateSubscriptionRequest) => {
  const response = await api.post<{ subscription: any }>(
    SUBSCRIPTION_ENDPOINTS.SUBSCRIPTIONS,
    data,
  );
  return response.data;
};

export const getSubscriptionStats = async () => {
  const response = await api.get<{ stats: SubscriptionStats }>(
    SUBSCRIPTION_ENDPOINTS.STATS,
  );
  return response.data;
};

export const updateSubscription = async (id: string, data: any) => {
  const response = await api.put<{ subscription: any }>(
    SUBSCRIPTION_ENDPOINTS.SUBSCRIPTION_BY_ID(id),
    data,
  );
  return response.data;
};

export const deleteSubscription = async (id: string) => {
  const response = await api.delete<{ subscription: any }>(
    SUBSCRIPTION_ENDPOINTS.SUBSCRIPTION_BY_ID(id),
  );
  return response.data;
};

export const getUsers = async () => {
  return getAllCustomers({ limit: 100 });
};

export const getProducts = async () => {
  return getAllProducts({ limit: 100 });
};

export const runRenewals = async () => {
  const response = await api.post<any>(
    SUBSCRIPTION_ENDPOINTS.RENEWALS,
  );
  return response.data;
};

export const subscriptionApi = {
  getSubscriptions,
  createSubscription,
  getSubscriptionStats,
  updateSubscription: (id: string, data: any) =>
    api.put(SUBSCRIPTION_ENDPOINTS.SUBSCRIPTION_BY_ID(id), data).then((res) => res.data),
  deleteSubscription,
  getUsers,
  getProducts,
  runRenewals,
};
export default subscriptionApi;
