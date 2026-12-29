import { useEffect, useRef, useState } from "react";
import { LinkIcon, Loader2, LogOut, ShieldCheck, Zap } from "lucide-react";
import DefaultButton from "@/shared/components/DefaultButton";
import { useTranslation } from "@/shared/i18n/useTranslation";
import { api } from "@/config/api";
import { showErrorToast } from "@/shared/utils/toast";
import GatewayCard from "./GatewayCard";
import type { GatewayConnectionStatus } from "../types";

const getErrorMessage = (error: unknown, fallback: string) => {
  if (typeof error === "object" && error !== null && "response" in error) {
    const response = (error as { response?: { data?: { message?: unknown; error?: unknown } } }).response;
    const message = response?.data?.message ?? response?.data?.error;
    if (typeof message === "string" && message.trim()) return message;
  }
  return error instanceof Error && error.message ? error.message : fallback;
};

interface ConnectionStatusCardProps {
  status: GatewayConnectionStatus;
  onStatusChange: (status: GatewayConnectionStatus) => void;
  className?: string;
}

const ConnectionStatusCard = ({
  status,
  onStatusChange,
  className,
}: ConnectionStatusCardProps) => {
  const { t } = useTranslation();
  const isConnected = status === "connected";
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPolling = () => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  useEffect(() => {
    if (isConnected) {
      stopPolling();
      setQrDataUrl(null);
    }
  }, [isConnected]);

  useEffect(() => () => stopPolling(), []);

  useEffect(() => {
    if (status !== "loading" && status !== "qr_ready") return;
    stopPolling();
    pollRef.current = setInterval(async () => {
      try {
        const res = await api.get<{
          status: GatewayConnectionStatus;
          qrDataUrl: string | null;
        }>("/whatsapp/qr-data");
        const nextStatus = res.data.status;
        setQrDataUrl(res.data.qrDataUrl);
        onStatusChange(nextStatus);
      } catch {
        // Keep polling through transient network errors while linking.
      }
    }, 3000);
    return stopPolling;
  }, [status, onStatusChange]);

  const handleLink = async () => {
    setQrDataUrl(null);
    try {
      await api.post("/whatsapp/init");
      onStatusChange("loading");
    } catch (error) {
      showErrorToast(
        getErrorMessage(error, t("Failed to initialize WhatsApp")),
      );
    }
  };

  const handleDisconnect = async () => {
    setIsDisconnecting(true);
    try {
      await api.post("/whatsapp/disconnect");
      stopPolling();
      setQrDataUrl(null);
      onStatusChange("disconnected");
    } catch (error) {
      showErrorToast(
        getErrorMessage(error, t("Failed to disconnect WhatsApp")),
      );
    } finally {
      setIsDisconnecting(false);
    }
  };

  return (
    <GatewayCard
      title={t("Connections")}
      icon={<Zap size={24} className="text-[#000000]" />}
      className={className}
      contentClassName="flex flex-col items-center justify-center gap-4 px-5 py-10 text-center sm:px-6 sm:py-12"
    >
      {qrDataUrl ? (
        <>
          <img
            src={qrDataUrl}
            alt="WhatsApp QR"
            className="size-52 rounded-[12px] border border-[#E5E2DD] animate-in fade-in zoom-in-95 duration-200"
          />
          <p className="text-[14px] text-[#595959] animate-in fade-in duration-200">
            {t("Scan this QR code with WhatsApp on your phone")}
          </p>
        </>
      ) : (
        <span
          className={`flex size-34.5 items-center justify-center rounded-[32px] transition-all duration-300 group-hover/card:scale-[1.03] ${
            isConnected ? "bg-[#E2F4ED]" : "bg-[#FFF0F0]"
          }`}
        >
          <ShieldCheck
            size={90}
            className={`transition-colors duration-300 ${isConnected ? "text-[#059B5A]" : "text-[#C90000]"}`}
          />
        </span>
      )}

      {!qrDataUrl && (
        <div className="flex flex-col gap-1.5">
          <h4 className="text-[20px] font-bold text-[#333333]">
            {isConnected
              ? t("Securely Connected")
              : status === "loading"
                ? t("Initializing...")
                : status === "qr_ready"
                  ? t("Waiting for QR scan...")
                  : t("Not Connected")}
          </h4>
          <p className="text-[14px] text-[#595959]">
            {isConnected
              ? t("The system is ready to send OTPs through your device.")
              : status === "loading" || status === "qr_ready"
              ? t("Starting WhatsApp client, please wait...")
              : t("Link your device to start sending OTPs and notifications.")}
          </p>
        </div>
      )}

      {isConnected ? (
        <DefaultButton
          data={{
            buttonText: isDisconnecting ? t("Disconnecting...") : t("Disconnect Account"),
            icon: <LogOut className="size-4.5 transition-transform duration-200 group-hover:scale-110" />,
            onClick: handleDisconnect,
            disabled: isDisconnecting,
            className: "group mt-2 bg-[#C90000] text-white hover:bg-[#A60000] transition-all duration-200 hover:shadow-xs active:scale-[0.98]",
          }}
        />
      ) : !qrDataUrl ? (
        <DefaultButton
          data={{
            buttonText:
              status === "loading" || status === "qr_ready"
                ? t("Waiting for QR...")
                : t("Link Account"),
            icon: status === "loading" || status === "qr_ready"
              ? <Loader2 className="size-4.5 animate-spin" />
              : <LinkIcon className="size-4.5 transition-transform duration-200 group-hover:scale-110" />,
            onClick: status === "loading" || status === "qr_ready" ? () => {} : handleLink,
            className: "group mt-2 transition-all duration-200 hover:shadow-xs active:scale-[0.98]",
          }}
        />
      ) : null}
    </GatewayCard>
  );
};

export default ConnectionStatusCard;
