import { api } from "@/config/api";
import type { ComboDeal } from "../types";

const COMBOS_BASE = "/offers/combos";

export const getCombos = async () => {
  const response = await api.get<{ combos: ComboDeal[] }>(COMBOS_BASE);
  return response.data;
};

export const createCombo = async (data: ComboDeal) => {
  const response = await api.post<{ combo: ComboDeal }>(COMBOS_BASE, data);
  return response.data;
};

export const updateCombo = async (id: string, data: ComboDeal) => {
  const response = await api.put<{ combo: ComboDeal }>(`${COMBOS_BASE}/${id}`, data);
  return response.data;
};

export const toggleComboStatus = async (id: string) => {
  const response = await api.patch<{ combo: ComboDeal }>(`${COMBOS_BASE}/${id}/toggle`);
  return response.data;
};

export const deleteCombo = async (id: string) => {
  const response = await api.delete<{ message: string }>(`${COMBOS_BASE}/${id}`);
  return response.data;
};

export const comboApi = {
  getCombos,
  createCombo,
  updateCombo,
  toggleComboStatus,
  deleteCombo,
};
export default comboApi;
