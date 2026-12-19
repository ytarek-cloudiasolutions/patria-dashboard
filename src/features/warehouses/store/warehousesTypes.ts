export type WarehouseType = "main" | "sub";
// Backend's InternalTransfer.status enum is only these three — "completed"
// was never a real value here (no code path ever sets or sends it).
export type TransferStatus = "pending" | "approved" | "rejected";

export interface WarehouseManager {
  name: string;
  email: string;
}

export interface Warehouse {
  _id: string;
  warehouseId: string;
  name: string;
  type: WarehouseType;
  address?: string;
  manager?: WarehouseManager | string;
  isActive: boolean;
}

export interface TransferProduct {
  productId: string;
  // Only present on a GET response (copied from Product.name at creation
  // time by the backend) — never sent in a create request.
  productName?: string;
  quantity: number;
}

export interface PopulatedWarehouseRef {
  _id: string;
  name: string;
}

export interface Transfer {
  _id: string;
  fromWarehouseId: PopulatedWarehouseRef;
  toWarehouseId: PopulatedWarehouseRef;
  // The real wire field is `items`, not `products` — see
  // WarehousesPage's own `t.items ?? t.products ?? []` fallback, which
  // was defending against this exact mismatch.
  items: TransferProduct[];
  status: TransferStatus;
  notes?: string;
  transferredBy?: PopulatedWarehouseRef;
}

export interface GetWarehousesResponse {
  warehouses: Warehouse[];
  mainWarehouses: Warehouse[];
  subWarehouses: Warehouse[];
}

export interface GetTransfersResponse {
  transfers: Transfer[];
}

export interface CreateWarehouseRequest {
  name: string;
  type?: WarehouseType;
  address?: string;
  manager?: string;
}

export interface UpdateWarehouseRequest {
  name?: string;
  type?: WarehouseType;
  address?: string;
  manager?: string;
  isActive?: boolean;
}

export interface CreateTransferRequest {
  fromWarehouseId: string;
  toWarehouseId: string;
  // The real wire field — WarehousesPage.handleCreateTransfer sends `items`
  // (and had to `as any` cast around this type to do it), matching the
  // backend's InternalTransfer.items. `products` never existed on the wire.
  items: TransferProduct[];
  notes?: string;
}

export interface UpdateTransferStatusRequest {
  // Backend's InternalTransfer.status enum is only pending/approved/rejected
  // — no code path ever sends "completed", and the controller's
  // findByIdAndUpdate has no runValidators, so it would silently persist if
  // ever sent despite not being a real status.
  status: "approved" | "rejected";
}

export type WarehousesOperation =
  | "fetch"
  | "create"
  | "update"
  | "delete"
  | "fetchTransfers"
  | "createTransfer"
  | "updateTransferStatus";

export interface WarehousesLoadingState {
  fetch: boolean;
  create: boolean;
  update: boolean;
  delete: boolean;
  fetchTransfers: boolean;
  createTransfer: boolean;
  updateTransferStatus: boolean;
}

export interface WarehousesErrorState {
  fetch: string | null;
  create: string | null;
  update: string | null;
  delete: string | null;
  fetchTransfers: string | null;
  createTransfer: string | null;
  updateTransferStatus: string | null;
}

export interface WarehousesState {
  warehouses: Warehouse[];
  mainWarehouses: Warehouse[];
  subWarehouses: Warehouse[];
  transfers: Transfer[];
  loading: WarehousesLoadingState;
  errors: WarehousesErrorState;
  successMessage: string | null;
}
