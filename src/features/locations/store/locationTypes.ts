import type { DeliveryZone, LocationStats } from "../types";

export type Location = DeliveryZone;

export interface GetLocationsResponse {
  locations: Location[];
  stats: LocationStats;
}

export interface LocationResponse {
  location: Location;
  message?: string;
}

export interface CreateLocationRequest {
  name: string;
  nameAr?: string;
  deliveryFee: number;
  minOrder?: number;
  minOrderAmount: number;
  estimatedMinutes?: number;
  polygon?: import("../types").ZonePoint[];
  isActive: boolean;
  status?: string;
  centerLat?: number;
  centerLng?: number;
  radiusKm?: number;
}

export interface UpdateLocationRequest {
  locationId: string;
  data: Partial<CreateLocationRequest>;
}

export interface DeleteLocationRequest {
  locationId: string;
}

export interface ToggleLocationStatusRequest {
  locationId: string;
  isActive: boolean;
}

export type CreateLocationResponse = LocationResponse;
export type UpdateLocationResponse = LocationResponse;
export type DeleteLocationResponse = { message?: string };
export type ToggleLocationStatusResponse = LocationResponse;

export type LocationsOperation =
  | "fetch"
  | "create"
  | "update"
  | "delete"
  | "toggle";

export type LocationsLoadingState = Record<LocationsOperation, boolean>;
export type LocationsErrorState = Record<LocationsOperation, string | null>;

export interface LocationsState {
  locations: Location[];
  stats: LocationStats;
  loading: LocationsLoadingState;
  errors: LocationsErrorState;
  successMessage: string | null;
}
