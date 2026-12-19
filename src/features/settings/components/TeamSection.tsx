import { Users } from "lucide-react";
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
import DefaultButton from "@/shared/components/DefaultButton";
import DropdownSelect from "@/shared/components/DropdownSelect";
import { useTranslation } from "@/shared/i18n/useTranslation";
import SectionCard from "./SectionCard";
import { ROLE_OPTIONS } from "../data";
import type { PermissionLevel, TeamMember, TeamRole } from "../types";

interface TeamSectionProps {
  members: TeamMember[];
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onRoleChange: (id: string | number, role: TeamRole) => void;
  onInvite: () => void;
  onDropdownOpenChange: (open: boolean) => void;
}

const PERMISSION_STYLES: Record<PermissionLevel, string> = {
  "View Only": "border-[#004EF9] bg-[#EDF4FB] text-[#3574FF]",
  "Edit Only": "border-[#7E00D7] bg-[#F3E9FA] text-[#9524E4]",
};

const PermissionBadge = ({ level }: { level: PermissionLevel }) => {
  const { t } = useTranslation();
  return (
    <Badge
      className={cn(
        "h-6 rounded-full border px-3 py-0 text-[11px] font-semibold transition-transform duration-150 hover:scale-105",
        PERMISSION_STYLES[level],
      )}
    >
      {t(level)}
    </Badge>
  );
};

const RoleSelect = ({
  member,
  onRoleChange,
  onDropdownOpenChange,
}: {
  member: TeamMember;
  onRoleChange: (id: string | number, role: TeamRole) => void;
  onDropdownOpenChange: (open: boolean) => void;
}) => {
  const { t } = useTranslation();
  return (
    <DropdownSelect
      options={ROLE_OPTIONS.map((o) => ({ ...o, label: t(o.label) }))}
      selected={member.role}
      onSelect={(value) => onRoleChange(member.id, value as TeamRole)}
      onOpenChange={onDropdownOpenChange}
      align="start"
      className="h-10 w-full min-w-0 px-2"
      contentClassName="md:w-[var(--radix-dropdown-menu-trigger-width)]"
    />
  );
};

const TeamSection = ({
  members,
  currentPage,
  totalPages,
  onPageChange,
  onRoleChange,
  onInvite,
  onDropdownOpenChange,
}: TeamSectionProps) => {
  const { t } = useTranslation();
  return (
    <SectionCard
      icon={<Users size={32} />}
      title={t("Team Management")}
      subtitle={t("Manage administrator roles and access levels")}
      contentClassName="px-0 py-0 sm:px-0 sm:py-0"
      action={
        <DefaultButton
          data={{
            buttonText: t("Invite Member"),
            icon: <span className="inline-block text-[18px] leading-none transition-transform duration-200 group-hover:rotate-90">+</span>,
            onClick: onInvite,
            className: "group h-10 sm:h-11 transition-all duration-200 hover:shadow-xs active:scale-[0.98]",
          }}
        />
      }
    >
      {/* Mobile cards */}
      <div className="flex flex-col gap-3 p-4 md:hidden">
        {members.map((member) => (
          <div
            key={member.id}
            className="rounded-2xl border border-[#E5E5E5] bg-white px-4 py-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm"
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[14px] font-semibold text-[#333333]">
                  {member.name}
                </p>
                <p className="text-[12px] text-[#8B8B8B]">{member.roleLabel}</p>
              </div>
              <PermissionBadge level={member.permission} />
            </div>
            <div className="mb-3">
              <p className="text-[13px] text-[#28293D]">{member.email}</p>
              <p className="text-[12px] text-[#8B8B8B]" dir="ltr">{member.phone}</p>
            </div>
            <div className="mb-3 flex items-center justify-between">
              <span className="text-[12px] font-semibold uppercase tracking-wide text-[#8B8B8B]">
                {member.performance}
              </span>
            </div>
            <RoleSelect
              member={member}
              onRoleChange={onRoleChange}
              onDropdownOpenChange={onDropdownOpenChange}
            />
          </div>
        ))}
      </div>

      {/* Desktop table */}
      <div className="hidden min-w-0 md:block **:data-[slot=table-container]:rounded-none **:data-[slot=table-container]:border-0">
        <Table className="w-full table-fixed border-0">
          <colgroup>
            <col className="w-[19%]" />
            <col className="w-[29%]" />
            <col className="w-[20%]" />
            <col className="w-[15%]" />
            <col className="w-[17%]" />
          </colgroup>
          <TableHeader className="bg-white [&_tr:hover]:bg-white">
            <TableRow className="relative after:absolute after:inset-x-2 after:bottom-0 after:h-px after:bg-[#E5E5E5]">
              <TableHead className="px-2 py-4 text-start whitespace-normal">{t("MEMBER")}</TableHead>
              <TableHead className="px-2 py-4 text-center whitespace-normal">{t("CONTACT")}</TableHead>
              <TableHead className="px-2 py-4 text-center whitespace-normal">{t("ROLE")}</TableHead>
              <TableHead className="px-2 py-4 text-center whitespace-normal">{t("PERFORMANCE")}</TableHead>
              <TableHead className="px-2 py-4 text-center whitespace-normal">{t("PERMISSIONS")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {members.map((member) => (
              <TableRow key={member.id} className="hover:bg-[#FAFAF8] transition-colors duration-150">
                <TableCell className="px-2 py-4 whitespace-normal">
                  <p className="break-words text-[14px] font-semibold text-[#333333]">
                    {member.name}
                  </p>
                  <p className="text-[12px] text-[#8B8B8B]">{member.roleLabel}</p>
                </TableCell>
                <TableCell className="px-2 py-4 text-center whitespace-normal">
                  <p className="break-all text-[13px] font-semibold text-[#28293D]">
                    {member.email}
                  </p>
                  <p className="break-all text-[12px] text-[#8B8B8B]" dir="ltr">{member.phone}</p>
                </TableCell>
                <TableCell className="px-2 py-4 text-center">
                  <RoleSelect
                    member={member}
                    onRoleChange={onRoleChange}
                    onDropdownOpenChange={onDropdownOpenChange}
                  />
                </TableCell>
                <TableCell className="px-2 py-4 text-[13px] font-semibold text-[#28293D] text-center whitespace-normal">
                  {member.performance}
                </TableCell>
                <TableCell className="px-2 py-4 text-center">
                  <div className="flex justify-end">
                    <PermissionBadge level={member.permission} />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 border-t border-[#E5E5E5] px-4 py-4">
          <button
            type="button"
            disabled={currentPage === 1}
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            className="flex size-9 cursor-pointer items-center justify-center rounded-[8px] border border-[#E5E5E5] bg-white text-[#28293D] transition-all duration-150 hover:bg-[#F5F0EA] disabled:opacity-50 disabled:hover:bg-white"
          >
            &lt;
          </button>
          {Array.from({ length: totalPages }, (_, index) => index + 1).map((page) => (
            <button
              key={page}
              type="button"
              onClick={() => onPageChange(page)}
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
            onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
            className="flex size-9 cursor-pointer items-center justify-center rounded-[8px] border border-[#E5E5E5] bg-white text-[#28293D] transition-all duration-150 hover:bg-[#F5F0EA] disabled:opacity-50 disabled:hover:bg-white"
          >
            &gt;
          </button>
        </div>
      )}
    </SectionCard>
  );
};

export default TeamSection;
