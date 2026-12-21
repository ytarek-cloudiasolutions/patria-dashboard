export type TableSection = "main_hall" | "terrace" | "vip" | "counter";

export type TableStatus = "available" | "occupied";

export interface Table {
  _id: string;
  number: number;
  capacity: number;
  section: TableSection;
  status: TableStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Pagination {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export type GetTablesResponse = {
  pagination: Pagination;
  message?: string;
} & (
  | { data: Table[]; tables?: never }
  | { tables: Table[]; data?: never }
);

export interface CreateTableRequest {
  number: number;
  capacity: number;
  section: TableSection;
}

export interface TableResponse {
  table: Table;
  message?: string;
}

export interface DeleteTableResponse {
  message: string;
}

export interface UpdateTableStatusRequest {
  tableId: string;
  status: TableStatus;
  /** Currently viewed reservation date, used to refresh reservations after the table changes. */
  reservationDate?: string;
}

export interface DeleteTableRequest {
  tableId: string;
}

export type ReservationStatus =
  | "on_hold"
  | "confirmed"
  | "sitting"
  | "ended"
  | "cancelled";

export interface Reservation {
  _id: string;
  customerName: string;
  phone: string;
  customerEmail?: string;
  numberOfPeople: number;
  date: string;
  time: string;
  tableId: Table | string | null;
  status: ReservationStatus;
  createdAt?: string;
  updatedAt?: string;
  __v?: number;
}

export interface GetReservationsResponse {
  data: Reservation[];
  pagination: Pagination;
  message?: string;
}

export interface ReservationResponse {
  reservation: Reservation;
  message?: string;
}

export interface CreateReservationRequest {
  customerName: string;
  phone: string;
  customerEmail?: string;
  date: string;
  time: string;
  numberOfPeople: number;
  tableId: string;
}

export interface UpdateReservationStatusRequest {
  reservationId: string;
  status: ReservationStatus;
  previousStatus?: ReservationStatus;
}

export interface DeleteReservationRequest {
  reservationId: string;
}

export type CreateTableResponse = TableResponse;
export type UpdateTableStatusResponse = TableResponse;
export type DeleteReservationResponse = DeleteTableResponse;
export type CreateReservationResponse = ReservationResponse;
export type UpdateReservationStatusResponse = ReservationResponse;

export type TablesOperation =
  | "fetch"
  | "create"
  | "updateStatus"
  | "delete"
  | "fetchReservations"
  | "createReservation"
  | "updateReservationStatus"
  | "deleteReservation";

export type TablesLoadingState = Record<TablesOperation, boolean>;
export type TablesErrorState = Record<TablesOperation, string | null>;

export interface TablesState {
  tables: Table[];
  pagination: Pagination | null;
  togglingTableId: string | null;
  reservations: Reservation[];
  reservationsPagination: Pagination | null;
  togglingReservationId: string | null;
  loading: TablesLoadingState;
  errors: TablesErrorState;
  successMessage: string | null;
}
