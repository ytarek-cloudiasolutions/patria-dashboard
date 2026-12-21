import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarPlus, Loader2, Plus, X, Armchair } from "lucide-react";
import HeaderLayout from "@/layouts/HeaderLayout";
import DefaultButton from "@/shared/components/DefaultButton";
import DatePicker from "@/shared/components/DatePicker";
import DeleteDialog from "@/shared/components/DeleteDialog";
import SearchInputField from "@/shared/components/SearchInputField";

import TablesTabs from "./components/TablesTabs";
import TableCard from "./components/TableCard";
import TableOrdersDialog from "./components/TableOrdersDialog";
import ReservationsTable from "./components/ReservationsTable";
import AddTableDialog from "./components/AddTableDialog";
import NewReservationDialog from "./components/NewReservationDialog";

import { useTables } from "./hooks/useTables";
import { useTranslation } from "@/shared/i18n/useTranslation";
import { getSocket } from "@/shared/lib/socket";
import type { Table, TableSection, ReservationStatus } from "./store/tableTypes";
import type {
  AddTableFormData,
  ReservationFormData,
} from "./types";
import { convertTo24Hour } from "./utils/tableHelpers";

const getTodayDateString = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const TablesPage = () => {
  const { t } = useTranslation();
  const {
    tables,
    isFetchingTables,
    togglingTableId,
    isCreatingReservation,
    errors,
    getTables,
    createTable,
    updateTableStatus,
    deleteTable: deleteTableAction,

    // Reservations
    reservations,
    togglingReservationId,
    isFetchingReservations,
    getReservations,
    createReservation,
    updateReservationStatus: updateReservationStatusAction,
    deleteReservation: deleteReservationAction,
  } = useTables();

  const [activeSection, setActiveSection] =
    useState<TableSection>("main_hall");
  const [search, setSearch] = useState("");
  const [reservationDate, setReservationDate] = useState(getTodayDateString);

  const [isAddTableOpen, setIsAddTableOpen] = useState(false);
  const [isReservationOpen, setIsReservationOpen] = useState(false);
  const [deletingTable, setDeletingTable] = useState<Table | null>(null);
  const [viewingOrdersTable, setViewingOrdersTable] = useState<Table | null>(null);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  const [tablesLoaded, setTablesLoaded] = useState(false);
  const [reservationsLoaded, setReservationsLoaded] = useState(false);

  const tablesStarted = useRef(isFetchingTables);
  const reservationsStarted = useRef(isFetchingReservations);
  const reservationCreateStarted = useRef(false);

  useEffect(() => {
    if (isFetchingTables) {
      tablesStarted.current = true;
    } else if (tablesStarted.current) {
      setTablesLoaded(true);
    }
  }, [isFetchingTables]);

  useEffect(() => {
    if (isFetchingReservations) {
      reservationsStarted.current = true;
    } else if (reservationsStarted.current) {
      setReservationsLoaded(true);
    }
  }, [isFetchingReservations]);

  // Fetch tables and reservations on mount
  useEffect(() => {
    getTables();
  }, [getTables]);

  // Fetch reservations whenever the selected date changes
  useEffect(() => {
    if (reservationDate) {
      getReservations({ date: reservationDate });
    }
  }, [reservationDate, getReservations]);

  useEffect(() => {
    if (isCreatingReservation) {
      reservationCreateStarted.current = true;
      return;
    }

    if (!reservationCreateStarted.current) return;
    reservationCreateStarted.current = false;
    if (!errors.createReservation && reservationDate) {
      getReservations({ date: reservationDate });
    }
  }, [
    errors.createReservation,
    getReservations,
    isCreatingReservation,
    reservationDate,
  ]);

  // This screen never listened for any live update at all — changing a
  // table's status (or a reservation's) anywhere else (POS, another open
  // tab) never showed up here until the whole dashboard was reloaded.
  useEffect(() => {
    const socket = getSocket();

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const refreshTables = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => getTables(), 300);
    };
    const refreshReservations = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        if (reservationDate) getReservations({ date: reservationDate });
      }, 300);
    };

    socket.on("connect", refreshTables);
    socket.on("tableCreated", refreshTables);
    socket.on("tableUpdated", refreshTables);
    socket.on("tableStatusUpdated", refreshTables);
    socket.on("tableDeleted", refreshTables);
    socket.on("newOrder", refreshTables);
    socket.on("orderUpdated", refreshTables);

    socket.on("reservationCreated", refreshReservations);
    socket.on("reservationUpdated", refreshReservations);
    socket.on("reservationDeleted", refreshReservations);

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      socket.off("connect", refreshTables);
      socket.off("tableCreated", refreshTables);
      socket.off("tableUpdated", refreshTables);
      socket.off("tableStatusUpdated", refreshTables);
      socket.off("tableDeleted", refreshTables);
      socket.off("newOrder", refreshTables);
      socket.off("orderUpdated", refreshTables);
      socket.off("reservationCreated", refreshReservations);
      socket.off("reservationUpdated", refreshReservations);
      socket.off("reservationDeleted", refreshReservations);
    };
  }, [getTables, getReservations, reservationDate]);

  const sectionTables = useMemo(() => {
    const q = search.toLowerCase().trim();
    return tables.filter((t) => {
      if (t.section !== activeSection) return false;
      if (!q) return true;
      return (
        String(t.number).includes(q) ||
        t.section.toLowerCase().includes(q) ||
        t.status.toLowerCase().includes(q)
      );
    });
  }, [tables, activeSection, search]);

  const filteredReservations = useMemo(() => {
    const q = search.toLowerCase().trim();

    return reservations.filter((r) => {
      if (!q) return true;

      return [
        r.customerName,
        r.phone,
        String(r.numberOfPeople),
        r.date,
        typeof r.tableId === "object" && r.tableId
          ? String(r.tableId.number)
          : typeof r.tableId === "string"
            ? r.tableId
            : "",
        r.status,
      ].some((value) => value && value.toLowerCase().includes(q));
    });
  }, [reservations, search]);

  const reservationEmptyMessage =
    reservations.length === 0
      ? t("No reservations yet.")
      : search.trim()
        ? t("No reservations match your search.")
        : t("No reservations yet.");

  const handleAddTable = (data: AddTableFormData) => {
    createTable({
      number: Number(data.number) || 0,
      capacity: Number(data.capacity) || 0,
      section: data.section,
    });
    setIsAddTableOpen(false);
  };

  const handleToggleStatus = (table: Table) => {
    const newStatus = table.status === "available" ? "occupied" : "available";
    updateTableStatus({
      tableId: table._id,
      status: newStatus,
      reservationDate,
    });
  };

  const handleConfirmDelete = () => {
    if (!deletingTable) return;
    deleteTableAction({ tableId: deletingTable._id });
    setDeletingTable(null);
  };

  const handleStatusChange = (id: string, status: ReservationStatus) => {
    const r = reservations.find((item) => item._id === id);
    if (!r) return;

    // "Cancelled" is a normal status value on the backend (RESERVATION_STATUS
    // enum) — it used to hard-DELETE the reservation instead, permanently
    // destroying the record so a cancelled booking could never be reviewed
    // afterward.
    updateReservationStatusAction({
      reservationId: id,
      status,
      previousStatus: r.status,
    });
  };

  const handleAddReservation = (data: ReservationFormData) => {
    createReservation({
      customerName: data.name.trim(),
      phone: data.phone.trim(),
      date: data.date,
      time: convertTo24Hour(data.time),
      numberOfPeople: Number(data.people) || 0,
      tableId: data.table,
    });
  };

  const isLoading = !tablesLoaded || !reservationsLoaded;

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] w-full items-center justify-center">
        <Armchair className="size-16 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <>
      {isDropdownOpen && (
        <div className="pointer-events-none fixed inset-0 z-40 bg-black/40" />
      )}

      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <HeaderLayout
          title={t("Tables")}
          description={t("Manage and track table and reservation status")}
        />
        <div className="flex flex-wrap items-center gap-3">
          <DefaultButton
            data={{
              buttonText: t("New Reservation"),
              icon: <CalendarPlus className="size-4.5 text-primary transition-transform duration-200 ease-out group-hover:scale-110" />,
              onClick: () => setIsReservationOpen(true),
              className:
                "border-0 bg-[#F5F0EA] text-primary hover:bg-[#F5F0EA] hover:text-primary shadow-none cursor-pointer transition-all duration-200 hover:shadow-xs active:scale-[0.98] group",
            }}
          />
          <DefaultButton
            data={{
              buttonText: t("Add New Table"),
              icon: <Plus className="size-4.5 transition-transform duration-200 group-hover:rotate-90" />,
              onClick: () => setIsAddTableOpen(true),
              className: "bg-primary text-white hover:bg-primary cursor-pointer transition-all duration-200 hover:shadow-xs active:scale-[0.98] group",
            }}
          />
        </div>
      </div>

      <div className="animate-in fade-in-50 duration-300">

      <div className="mb-5">
        <SearchInputField
          value={search}
          onChange={setSearch}
          placeholder={t("Search tables, reservations...")}
        />
      </div>

      <TablesTabs active={activeSection} onChange={setActiveSection} />

      {isFetchingTables ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="size-8 animate-spin text-primary" />
        </div>
      ) : (
        <div className="mb-8 flex flex-wrap items-center justify-start gap-6 self-stretch">
          {sectionTables.map((table) => (
            <TableCard
              key={table._id}
              table={table}
              isTogglingStatus={togglingTableId === table._id}
              onDelete={setDeletingTable}
              onToggleStatus={handleToggleStatus}
              onViewOrders={setViewingOrdersTable}
            />
          ))}
          {sectionTables.length === 0 && (
            <p className="w-full py-8 text-center text-[14px] text-[#8B8B8B]">
              {t("No tables in this section.")}
            </p>
          )}
        </div>
      )}

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-[20px] font-bold text-[#28293D]">
          {t("Today's Reservations")}
        </h2>
        <div className="sm:w-70">
          <DatePicker
            value={reservationDate}
            onChange={setReservationDate}
            placeholder="06/04/2026"
            popoverPlacement="bottom-right"
            withBackdrop
          />
          {reservationDate && reservationDate !== getTodayDateString() && (
            <button
              type="button"
              aria-label={t("Clear reservation date filter")}
              onClick={() => setReservationDate(getTodayDateString())}
              className="mt-2 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[8px] px-2 text-[13px] font-medium text-[#8B8B8B] hover:bg-[#F5F0EA] hover:text-[#28293D] transition-all duration-150 active:scale-95 group"
            >
              <X size={14} className="transition-transform duration-150 group-hover:rotate-90" />
              {t("Clear date")}
            </button>
          )}
        </div>
      </div>

      {isFetchingReservations ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="size-8 animate-spin text-primary" />
        </div>
      ) : (
        <ReservationsTable
          reservations={filteredReservations}
          emptyMessage={reservationEmptyMessage}
          togglingReservationId={togglingReservationId}
          onStatusChange={handleStatusChange}
          onDropdownOpenChange={setIsDropdownOpen}
        />
      )}
      </div>

      <AddTableDialog
        open={isAddTableOpen}
        defaultSection={activeSection}
        onOpenChange={setIsAddTableOpen}
        onSave={handleAddTable}
      />

      <NewReservationDialog
        open={isReservationOpen}
        tables={tables}
        onOpenChange={setIsReservationOpen}
        onSave={handleAddReservation}
      />

      <TableOrdersDialog
        table={viewingOrdersTable}
        onOpenChange={(open) => !open && setViewingOrdersTable(null)}
      />

      <DeleteDialog
        open={!!deletingTable}
        onOpenChange={(open) => !open && setDeletingTable(null)}
        data={{
          item: deletingTable ? String(deletingTable.number) : "",
          type: "table",
          typeBeforeName: true,
        }}
        onConfirm={handleConfirmDelete}
      />
    </>
  );
};

export default TablesPage;
