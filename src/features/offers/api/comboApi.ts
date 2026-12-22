import { api } from "@/config/api";
import type { ComboDeal, ComboWriteRequest } from "../types";

const COMBOS_BASE = "/offers/combos";

export const getCombos = async () => {
  const response = await api.get<{ combos?: ComboDeal[] }>(COMBOS_BASE);
  if (
    !Array.isArray(response.data?.combos) ||
    response.data.combos.some((combo) => typeof combo?.id !== "string")
  ) {
    throw new Error("Combo response did not contain a combos list");
  }
  return { combos: response.data.combos };
};

export const createCombo = async (data: ComboWriteRequest) => {
  const response = await api.post<{ combo?: ComboDeal }>(COMBOS_BASE, data);
  const combo = response.data?.combo;
  if (!combo || typeof combo.id !== "string") {
    throw new Error("Combo create response did not contain a combo");
  }
  return { combo };
};

export const updateCombo = async (id: string, data: ComboWriteRequest) => {
  const response = await api.put<{ combo?: ComboDeal }>(`${COMBOS_BASE}/${id}`, data);
  const combo = response.data?.combo;
  if (!combo || typeof combo.id !== "string") {
    throw new Error("Combo update response did not contain a combo");
  }
  return { combo };
};

export const toggleComboStatus = async (id: string) => {
  const response = await api.patch<{ combo?: ComboDeal }>(`${COMBOS_BASE}/${id}/toggle`);
  const combo = response.data?.combo;
  if (!combo || typeof combo.id !== "string") {
    throw new Error("Combo status response did not contain a combo");
  }
  return { combo };
};

export const deleteCombo = async (id: string) => {
  const response = await api.delete<{ message: string }>(`${COMBOS_BASE}/${id}`);
  if (typeof response.data?.message !== "string") {
    throw new Error("Combo delete response did not contain a message");
  }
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
