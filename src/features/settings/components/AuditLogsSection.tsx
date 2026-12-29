import { useCallback, useEffect, useState } from "react";
import { RefreshCw, ShieldCheck } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/components/ui/table";
import { Badge } from "@/shared/components/ui/badge";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/shared/i18n/useTranslation";
import { api } from "@/config/api";
import { showErrorToast } from "@/shared/utils/toast";
import SectionCard from "./SectionCard";

type MutationType = "Create" | "Update" | "Delete";

interface ApiAuditLog {
  _id: string;
  action: string;
  actorName: string;
  targetType: string;
  targetLabel: string;
  details: string;
  createdAt: string;
}

const MUTATION_STYLES: Record<MutationType, string> = {
  Update: "border-[#C7861E] bg-[#FFF5DC] text-[#C7861E]",
  Create: "border-[#059B5A] bg-[#E2F4ED] text-[#059B5A]",
  Delete: "border-[#C90000] bg-[#C90000] text-white",
};

const mutationTypeFor = (action: string): MutationType => {
  if (action.includes("created") || action.includes("unblocked")) return "Create";
  if (action.includes("deleted") || action.includes("blocked")) return "Delete";
  return "Update";
};

const Timestamp = ({ value }: { value: string }) => {
  const d = new Date(value);
  return (
    <div className="leading-tight">
      <p>{d.toLocaleDateString()}</p>
      <p>{d.toLocaleTimeString()}</p>
    </div>
  );
};

const MutationBadge = ({ mutation }: { mutation: MutationType }) => {
  const { t } = useTranslation();
  return (
    <Badge
      className={cn(
        "h-6 min-w-20 rounded-[30px] border px-3 py-0 text-[11px] font-semibold justify-center transition-transform duration-150 hover:scale-105",
        MUTATION_STYLES[mutation],
      )}
    >
      {t(mutation)}
    </Badge>
  );
};

const AuditCardRow = ({ log }: { log: ApiAuditLog }) => {
  const mutation = mutationTypeFor(log.action);
  return (
    <div className="rounded-2xl border border-[#E5E5E5] bg-white px-4 py-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm">
      <div className="mb-2 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[14px] font-semibold text-[#333333]">{log.actorName}</p>
          <p className="text-[12px] text-[#8B8B8B]">{new Date(log.createdAt).toLocaleString()}</p>
        </div>
        <MutationBadge mutation={mutation} />
      </div>
      <p className="truncate font-mono text-[12px] text-[#28293D]">
        {log.targetType}: {log.targetLabel}
      </p>
      {log.details && <p className="mt-1 break-words font-mono text-[11px] text-[#8B8B8B]">{log.details}</p>}
    </div>
  );
};

const AuditLogsSection = () => {
  const { t } = useTranslation();
  const [logs, setLogs] = useState<ApiAuditLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const load = useCallback(() => {
    setLoading(true);
    api
      .get("/system/audit-logs", { params: { limit: 50, page: currentPage } })
      .then(({ data }) => {
        setLogs(data?.data ?? []);
        setTotalPages(data?.pagination?.totalPages ?? 1);
      })
      .catch((error) => {
        setLogs([]);
        showErrorToast(
          error?.response?.data?.message || t("Failed to load audit logs"),
        );
      })
      .finally(() => setLoading(false));
  }, [currentPage, t]);

  useEffect(() => {
    load();
  }, [load]);

  const RefreshButton = () => (
    <button
      type="button"
      aria-label="Refresh"
      onClick={load}
      className="group flex size-10 cursor-pointer items-center justify-center rounded-[8px] bg-primary text-white hover:bg-primary/90 transition-all duration-200 hover:shadow-xs active:scale-95"
    >
      <RefreshCw className={cn("size-4.5 transition-transform duration-300", loading ? "animate-spin" : "group-hover:rotate-45")} />
    </button>
  );

  return (
    <SectionCard
      icon={<ShieldCheck size={32} />}
      title={t("Audit Log")}
      subtitle={t("Sensitive administrative actions — user, role, discount, customer, and inventory changes")}
      contentClassName="px-0 py-0 sm:px-0 sm:py-0"
      action={<RefreshButton />}
    >
      {!loading && logs.length === 0 ? (
        <p className="py-10 text-center text-[13px] text-[#8B8B8B]">
          {t("No sensitive actions recorded yet")}
        </p>
      ) : (
        <>
          {/* Mobile cards */}
          <div className="flex flex-col gap-3 p-4 md:hidden">
            {logs.map((log) => (
              <AuditCardRow key={log._id} log={log} />
            ))}
          </div>

          {/* Desktop table */}
          <div className="hidden min-w-0 md:block **:data-[slot=table-container]:rounded-none **:data-[slot=table-container]:border-0">
            <Table className="w-full table-fixed border-0">
              <colgroup>
                <col className="w-[19%]" />
                <col className="w-[18%]" />
                <col className="w-[15%]" />
                <col className="w-[24%]" />
                <col className="w-[24%]" />
              </colgroup>
              <TableHeader className="bg-white [&_tr:hover]:bg-white">
                <TableRow className="relative after:absolute after:inset-x-2 after:bottom-0 after:h-px after:bg-[#E5E5E5]">
                  <TableHead className="px-2 py-4 text-start whitespace-normal">{t("EVENT TIMESTAMP")}</TableHead>
                  <TableHead className="px-2 py-4 whitespace-normal">{t("ADMIN")}</TableHead>
                  <TableHead className="px-2 py-4 whitespace-normal">{t("TYPE")}</TableHead>
                  <TableHead className="px-2 py-4 whitespace-normal">{t("TARGET")}</TableHead>
                  <TableHead className="px-2 py-4 whitespace-normal">{t("DETAILS")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((log) => (
                  <TableRow key={log._id} className="hover:bg-[#FAFAF8] transition-colors duration-150">
                    <TableCell className="px-2 py-4 text-[13px] font-medium text-[#000000]" dir="ltr">
                      <Timestamp value={log.createdAt} />
                    </TableCell>
                    <TableCell className="px-2 py-4 whitespace-normal break-words text-[14px] font-semibold text-[#333333]">
                      {log.actorName}
                    </TableCell>
                    <TableCell className="px-2 py-4">
                      <MutationBadge mutation={mutationTypeFor(log.action)} />
                    </TableCell>
                    <TableCell className="px-2 py-4 whitespace-normal break-words font-mono text-[12px] text-[#28293D]" dir="ltr">
                      {log.targetType}: {log.targetLabel}
                    </TableCell>
                    <TableCell className="px-2 py-4 whitespace-normal break-words text-start font-mono text-[12px] text-[#8B8B8B]" dir="ltr">
                      {log.details}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 border-t border-[#E5E5E5] px-4 py-4">
          <button
            type="button"
            disabled={currentPage === 1}
            onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
            className="flex size-9 cursor-pointer items-center justify-center rounded-[8px] border border-[#E5E5E5] bg-white text-[#28293D] transition-all duration-150 hover:bg-[#F5F0EA] disabled:opacity-50 disabled:hover:bg-white"
          >
            &lt;
          </button>
          {Array.from({ length: totalPages }, (_, index) => index + 1).map((page) => (
            <button
              key={page}
              type="button"
              onClick={() => setCurrentPage(page)}
              className={cn(
                "flex size-9 cursor-pointer items-center justify-center rounded-[8px] text-[14px] font-semibold transition-all duration-150",
                page === currentPage
                  ? "bg-primary text-white shadow-2xs"
                  : "border border-[#E5E5E5] bg-white text-[#28293D] hover:bg-[#F5F0EA]",
              )}
            >
              {page}
            </button>
          ))}
          <button
            type="button"
            disabled={currentPage === totalPages}
            onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
            className="flex size-9 cursor-pointer items-center justify-center rounded-[8px] border border-[#E5E5E5] bg-white text-[#28293D] transition-all duration-150 hover:bg-[#F5F0EA] disabled:opacity-50 disabled:hover:bg-white"
          >
            &gt;
          </button>
        </div>
      )}
    </SectionCard>
  );
};

export default AuditLogsSection;
