import { api } from "@/config/api";
import { USER_ENDPOINTS } from "../constants/userConstants";
import type {
  GetUsersResponse,
  CreateUserRequest,
} from "../store/userTypes";

export const getUsers = async (params?: { page?: number; limit?: number }) => {
  const response = await api.get<GetUsersResponse>(
    USER_ENDPOINTS.ALL_USERS,
    { params },
  );
  return response.data;
};

export const getAllUsers = async (
  params?: { limit?: number },
): Promise<GetUsersResponse> => {
  const limit = params?.limit ?? 100;
  const firstPage = await getUsers({ page: 1, limit });
  if (!Array.isArray(firstPage.data)) {
    throw new Error("Users response did not contain a data list");
  }

  const users = [...firstPage.data];
  const totalPages = Math.max(1, Number(firstPage.pagination?.totalPages) || 1);
  for (let page = 2; page <= totalPages; page += 1) {
    const response = await getUsers({ page, limit });
    if (!Array.isArray(response.data)) {
      throw new Error(`Users response for page ${page} was invalid`);
    }
    users.push(...response.data);
  }

  const total = Number(firstPage.pagination?.total) || users.length;
  return {
    data: users,
    pagination: {
      total,
      page: 1,
      limit: users.length,
      totalPages: 1,
      hasNextPage: false,
      hasPrevPage: false,
    },
  };
};

export const createUser = async (data: CreateUserRequest) => {
  const response = await api.post<{ user: any }>(
    USER_ENDPOINTS.USERS,
    data,
  );
  return response.data;
};

export const updateUser = async (id: string, data: Partial<CreateUserRequest>) => {
  const response = await api.put<{ user: any }>(
    USER_ENDPOINTS.USER_BY_ID(id),
    data,
  );
  return response.data;
};

export const deleteUser = async (id: string) => {
  const response = await api.delete<{ message: string }>(
    USER_ENDPOINTS.USER_BY_ID(id),
  );
  return response.data;
};

export interface CustomerOrderRaw {
  _id: string;
  orderId?: string;
  createdAt: string;
  items?: { quantity?: number }[];
  total?: number;
  status: string;
}

export const getOrdersByCustomer = async (
  customerId: string,
): Promise<CustomerOrderRaw[]> => {
  const response = await api.get<{ data: CustomerOrderRaw[] }>(
    `/orders/customer/${customerId}`,
    { params: { limit: 100 } },
  );
  return response.data.data;
};

export const userApi = {
  getUsers,
  getAllUsers,
  createUser,
  updateUser,
  deleteUser,
  getOrdersByCustomer,
};
export default userApi;
