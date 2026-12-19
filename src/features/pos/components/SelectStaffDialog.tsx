import { useEffect, useState } from "react";
import { api } from "@/config/api";
import DropdownSelect from "@/shared/components/DropdownSelect";
import { Button } from "@/shared/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/shared/components/ui/dialog";
import { Input } from "@/shared/components/ui/input";
import { useTranslation } from "@/shared/i18n/useTranslation";
import { useAuth } from "@/features/auth";
import { showErrorToast } from "@/shared/utils/toast";
import { STAFF_MEMBERS } from "../data";
import type { OrderType, StaffMember } from "../types";
import { formatEgp } from "../utils";
import SuperAdminApprovalDialog from "./SuperAdminApprovalDialog";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export interface StaffOrderConfirmationData {
  staffId: string;
  staffName: string;
  discountType: "without_discount" | "percentage" | "fixed";
  discountValue: number;
  discountReason?: string;
  /** On-the-spot manager-override credentials — set only when the current
   *  user isn't already an admin/manager/super-admin themselves. Verified
   *  server-side atomically with applying the discount. */
  supervisorEmail?: string;
  supervisorPassword?: string;
}

type SelectStaffDialogProps = {
  open: boolean;
  orderType: OrderType;
  onOpenChange: (open: boolean) => void;
  onConfirm: (data: StaffOrderConfirmationData) => void;
};

const SelectStaffDialog = ({
  open,
  orderType,
  onOpenChange,
  onConfirm,
}: SelectStaffDialogProps) => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const normalizedRole = (user?.role || "").toLowerCase().replace(/[\s_-]+/g, "");
  // Matches the backend's own self-authorized role set for
  // /cashier-discounts/order-request (admin/manager/super-admin) — any of
  // these can apply the discount immediately with their own token, no
  // separate supervisor-override credentials needed.
  const isSuperAdmin =
    normalizedRole === "superadmin" ||
    normalizedRole === "super_admin" ||
    normalizedRole.includes("superadmin") ||
    normalizedRole === "admin" ||
    normalizedRole === "manager";

  const [selectedStaffId, setSelectedStaffId] = useState("");
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>(STAFF_MEMBERS);
  const [discountType, setDiscountType] = useState<"without_discount" | "percentage" | "fixed">("without_discount");
  const [discountValue, setDiscountValue] = useState("20");
  const [discountReason, setDiscountReason] = useState("");
  const [isValueFocused, setIsValueFocused] = useState(false);
  const [isApprovalOpen, setIsApprovalOpen] = useState(false);
  const [isStaffDropdownOpen, setIsStaffDropdownOpen] = useState(false);
  const [isDiscountDropdownOpen, setIsDiscountDropdownOpen] = useState(false);

  const isDropdownOpen = isStaffDropdownOpen || isDiscountDropdownOpen;

  useEffect(() => {
    if (!open) {
      setIsApprovalOpen(false);
      setIsStaffDropdownOpen(false);
      setIsDiscountDropdownOpen(false);
      return;
    }
    setSelectedStaffId("");
    setDiscountType("without_discount");
    setDiscountValue("20");
    setDiscountReason("");
    setIsApprovalOpen(false);
    setIsStaffDropdownOpen(false);
    setIsDiscountDropdownOpen(false);

    let active = true;
    const usersRequest = api
      .get("/users", { params: { limit: 100 } })
      .catch((error) => {
        showErrorToast(error?.response?.data?.message || t("Failed to load staff"));
        return null;
      });
    const accountsRequest = api
      .get("/pos/employee-accounts")
      .catch((error) => {
        showErrorToast(
          error?.response?.data?.message ||
            t("Failed to load employee account balances"),
        );
        return null;
      });

    Promise.all([usersRequest, accountsRequest]).then(([usersRes, accountsRes]) => {
      if (!active) return;

      const usersPayload: unknown = usersRes?.data;
      const userRecords = isRecord(usersPayload) ? usersPayload.data : usersPayload;
      const users = Array.isArray(userRecords) ? userRecords.filter(isRecord) : [];

      const accountsPayload: unknown = accountsRes?.data;
      const accountsRoot = isRecord(accountsPayload) ? accountsPayload : null;
      const nestedAccounts = accountsRoot?.data;
      const accountsData = isRecord(nestedAccounts)
        ? nestedAccounts.accounts
        : accountsRoot?.accounts;
      const accounts = Array.isArray(accountsData)
        ? accountsData.filter(isRecord)
        : [];
      const balances = new Map<string, number>();
      accounts.forEach((account) => {
        const staffReference = account.staffId;
        const staffId =
          typeof staffReference === "string"
            ? staffReference
            : isRecord(staffReference)
              ? String(staffReference._id || "")
              : String(account.id || "");
        const amount = Number(account.totalOwed ?? account.remaining ?? 0);
        balances.set(staffId, Number.isFinite(amount) ? amount : 0);
      });

      if (users.length > 0) {
        setStaffMembers(
          users.map((user) => {
            const id = String(user._id || user.id || "");
            return {
              id,
              name: String(user.name || user.email || "Staff Member"),
              role: String(user.role || "Staff"),
              remaining: balances.get(id) ?? 0,
            };
          }),
        );
      } else if (usersRes) {
        setStaffMembers(
          STAFF_MEMBERS.map((staff) => ({
            ...staff,
            remaining: balances.get(staff.id) ?? 0,
          })),
        );
      } else {
        setStaffMembers(
          STAFF_MEMBERS.map((staff) => ({
            ...staff,
            remaining: balances.get(staff.id) ?? 0,
          })),
        );
      }
    });

    return () => {
      active = false;
    };
  }, [open, t]);

  const selectedStaff =
    staffMembers.find((staff) => staff.id === selectedStaffId) ?? null;

  const staffOptions = staffMembers.map((staff) => ({
    value: staff.id,
    label: staff.role ? `${staff.name} (${staff.role})` : staff.name,
  }));

  const discountTypeOptions = [
    { value: "without_discount", label: t("Without discount") },
    { value: "percentage", label: t("Percentage %") },
    { value: "fixed", label: t("Fixed amount") },
  ];

  const handleConfirmOrder = () => {
    if (!selectedStaffId) return;

    const numValue = Number(discountValue) || 0;
    const finalVal =
      discountType === "percentage"
        ? Math.min(100, Math.max(0, numValue))
        : Math.max(0, numValue);

    if (discountType === "without_discount") {
      onConfirm({
        staffId: selectedStaffId,
        staffName: selectedStaff?.name || "Staff Member",
        discountType: "without_discount",
        discountValue: 0,
      });
      onOpenChange(false);
    } else if (isSuperAdmin) {
      // Already admin/manager/super-admin — the backend applies immediately
      // for their own role, no separate override credentials needed.
      onConfirm({
        staffId: selectedStaffId,
        staffName: selectedStaff?.name || "Staff Member",
        discountType,
        discountValue: finalVal,
        discountReason: discountReason.trim() || undefined,
      });
      onOpenChange(false);
    } else {
      // Non-privileged cashiers need a supervisor override, verified server-side.
      setIsApprovalOpen(true);
    }
  };

  const handleSuperAdminApproved = (credentials: { email: string; password: string }) => {
    setIsApprovalOpen(false);
    const numValue = Number(discountValue) || 0;
    const finalVal =
      discountType === "percentage"
        ? Math.min(100, Math.max(0, numValue))
        : Math.max(0, numValue);

    onConfirm({
      staffId: selectedStaffId,
      staffName: selectedStaff?.name || "Staff Member",
      discountType,
      discountValue: finalVal,
      discountReason: discountReason.trim() || undefined,
      supervisorEmail: credentials.email,
      supervisorPassword: credentials.password,
    });
    onOpenChange(false);
  };

  const getValuePlaceholder = () => {
    if (discountType === "without_discount") return "e.g. 20";
    if (discountType === "percentage") return "20 %";
    return "e.g. 50";
  };

  const getFormattedValue = () => {
    if (discountType === "without_discount") return "";
    if (isValueFocused) return discountValue;
    if (!discountValue) return "";
    if (discountType === "percentage") return `${discountValue} %`;
    return `${discountValue} EGP`;
  };

  return (
    <>
      {/* Dark backdrop blur effect when either dropdown is open */}
      {isDropdownOpen && (
        <div
          className="fixed inset-0 z-75 bg-black/50 backdrop-blur-[2px] transition-all animate-in fade-in-0 duration-200"
          aria-hidden="true"
        />
      )}

      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          showCloseButton={false}
          className="w-[620px] max-w-[calc(100%-2rem)] gap-0 rounded-[14px] border border-[#CACBD4] bg-white p-7 shadow-2xl sm:max-w-[620px]"
        >
          {/* Header */}
          <DialogHeader className="p-0 text-left mb-6">
            <DialogTitle className="text-[24px] font-semibold text-[#111827] tracking-[0.2px]">
              {t("Select Staff")}
            </DialogTitle>
          </DialogHeader>

          {/* Form Body */}
          <div className="flex flex-col gap-5">
            {/* Staff Member Field */}
            <div className="flex flex-col gap-2.5">
              <label className="text-[16px] font-medium text-black">
                {t("Staff Member")}
              </label>
              <DropdownSelect
                options={staffOptions}
                selected={selectedStaffId}
                onSelect={setSelectedStaffId}
                onOpenChange={setIsStaffDropdownOpen}
                placeholder={t("Select Staff")}
                align="start"
                className="h-[50px] w-full rounded-[12px] border border-[#E5E5E5] bg-white p-3 text-[16px] font-normal text-[#23252A] hover:bg-white data-[state=open]:border-[#8F6900] data-[state=open]:relative data-[state=open]:z-80 focus:border-[#8F6900] focus-visible:border-[#8F6900] focus-visible:ring-0 transition-colors cursor-pointer"
              />
            </div>

            {selectedStaff && (
              <div className="flex flex-col gap-1 rounded-[12px] border-[1.25px] border-dashed border-[#8F6900] bg-[#FAFAF7] px-3 py-3">
                <span className="text-[12px] font-normal leading-[16.8px] tracking-[0.24px] text-[#8B8B8B]">
                  {t("Remaining amount")}
                </span>
                <span className="text-[14px] font-semibold leading-[14.98px] tracking-[0.28px] text-black">
                  {formatEgp(selectedStaff.remaining ?? 0)}
                </span>
              </div>
            )}

            {/* Discount Type and Value Row */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Discount Type */}
              <div className="flex flex-col gap-2.5">
                <label className="text-[16px] font-medium text-black">
                  {t("Discount Type")}
                </label>
                <DropdownSelect
                  options={discountTypeOptions}
                  selected={discountType}
                  onSelect={(val) => {
                    const newType = val as "without_discount" | "percentage" | "fixed";
                    setDiscountType(newType);
                  }}
                  onOpenChange={setIsDiscountDropdownOpen}
                  placeholder={t("Without discount")}
                  align="start"
                  className="h-[50px] w-full rounded-[12px] border border-[#E5E5E5] bg-white p-3 text-[16px] font-normal text-[#23252A] hover:bg-white data-[state=open]:border-[#8F6900] data-[state=open]:relative data-[state=open]:z-80 focus:border-[#8F6900] focus-visible:border-[#8F6900] focus-visible:ring-0 transition-colors cursor-pointer"
                />
              </div>

              {/* Value */}
              <div className="flex flex-col gap-2.5">
                <label className="text-[16px] font-medium text-black">
                  {t("Value")}
                </label>
                {discountType === "without_discount" ? (
                  <div className="flex h-[50px] w-full items-center gap-3 rounded-[12px] border border-[#CACBD4] bg-[#E5E5E5] p-3 text-[16px] font-normal text-[#8B8B8B] select-none cursor-not-allowed">
                    <span className="flex-1 text-[#8B8B8B] leading-none">
                      {getValuePlaceholder()}
                    </span>
                  </div>
                ) : (
                  <Input
                    type="text"
                    placeholder={getValuePlaceholder()}
                    value={getFormattedValue()}
                    onFocus={() => setIsValueFocused(true)}
                    onBlur={() => setIsValueFocused(false)}
                    onChange={(e) => {
                      const clean = e.target.value.replace(/[^0-9.]/g, "");
                      if (discountType === "percentage") {
                        if (
                          clean === "" ||
                          (Number(clean) >= 0 && Number(clean) <= 100)
                        ) {
                          setDiscountValue(clean);
                        }
                      } else {
                        if (clean === "" || Number(clean) >= 0) {
                          setDiscountValue(clean);
                        }
                      }
                    }}
                    className="h-[50px] w-full rounded-[12px] border border-[#E5E5E5] bg-white p-3 text-[16px] font-normal text-[#23252A] placeholder:text-[#8B8B8B] outline-none focus:border-[#8F6900] focus:ring-0 focus-visible:ring-0 transition-colors"
                  />
                )}
              </div>
            </div>

            {/* Reason for the discount (Optional) - Only when discount is enabled */}
            {discountType !== "without_discount" && (
              <div className="flex flex-col gap-2.5 animate-in fade-in-50 duration-200">
                <label className="text-[16px] font-medium text-black">
                  {t("Reason for the discount")}{" "}
                  <span className="font-normal text-[#8B8B8B]">
                    ({t("Optional")})
                  </span>
                </label>
                <Input
                  type="text"
                  value={discountReason}
                  onChange={(e) => setDiscountReason(e.target.value)}
                  placeholder={t("Reason for the discount")}
                  className="h-[50px] w-full rounded-[12px] border border-[#E5E5E5] bg-white p-3 text-[16px] text-[#23252A] placeholder:text-[#8B8B8B] outline-none focus:border-[#8F6900] focus:ring-0 focus-visible:ring-0 transition-colors"
                />
              </div>
            )}
          </div>

          {/* Separator Line */}
          <div className="my-6 w-full border-t border-[#E5E5E5]" />

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="h-[50px] min-w-[120px] px-6 rounded-[5px] border border-[#8F6900] bg-white text-[16px] font-semibold text-[#8F6900] active:scale-[0.98] cursor-pointer"
            >
              {t("Cancel")}
            </Button>
            <Button
              type="button"
              onClick={handleConfirmOrder}
              disabled={
                !selectedStaffId ||
                (discountType !== "without_discount" && (!discountValue || Number(discountValue) <= 0))
              }
              className="h-[50px] min-w-[150px] px-6 rounded-[5px] bg-[#8F6900] text-[16px] font-semibold text-white active:scale-[0.98] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {orderType === "dine-in"
                ? t("Send to Kitchen")
                : t("Confirm Order")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Super Admin Approval Dialog on top */}
      <SuperAdminApprovalDialog
        open={isApprovalOpen}
        onOpenChange={setIsApprovalOpen}
        onCancel={() => setIsApprovalOpen(false)}
        onConfirm={handleSuperAdminApproved}
      />
    </>
  );
};

export default SelectStaffDialog;
