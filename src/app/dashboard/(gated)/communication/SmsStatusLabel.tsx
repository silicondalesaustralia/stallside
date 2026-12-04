import { smsActivityMode, type SmsActivityMode } from "@/lib/sms/audience";

export function smsModeLabelFromActivity(
  mode: SmsActivityMode,
): { label: string; tone: SmsActivityMode } {
  if (mode === "practice") return { label: "Practice", tone: "practice" };
  if (mode === "test") return { label: "Controlled test", tone: "test" };
  if (mode === "live") return { label: "Live", tone: "live" };
  return { label: "Unknown", tone: "unknown" };
}

export function smsStatusLabel(status: string): string {
  switch (status) {
    case "DRY_RUN":
      return "Practice only";
    case "QUEUED":
      return "Queued";
    case "SENT":
      return "Sent";
    case "DELIVERED":
      return "Delivered";
    case "FAILED":
      return "Failed";
    case "UNCERTAIN":
      return "Needs check";
    case "RECEIVED":
      return "Received";
    default:
      return status;
  }
}

export default function SmsStatusChip({
  provider,
  status,
  attribution,
  idempotencyKey,
}: {
  provider: string;
  status: string;
  attribution?: string | null;
  idempotencyKey?: string | null;
}) {
  const mode = smsModeLabelFromActivity(
    smsActivityMode({ provider, attribution, idempotencyKey }),
  );
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span
        className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
          mode.tone === "practice"
            ? "bg-amber-50 text-amber-900 outline outline-amber-200"
            : mode.tone === "live"
              ? "bg-emerald-50 text-emerald-900 outline outline-emerald-200"
              : mode.tone === "unknown"
                ? "bg-[var(--wash)] text-[var(--muted)] outline outline-[var(--line)]"
                : "bg-sky-50 text-sky-900 outline outline-sky-200"
        }`}
      >
        {mode.label}
      </span>
      <span className="rounded-md bg-[var(--wash)] px-2 py-0.5 text-xs font-medium text-[var(--muted)]">
        {smsStatusLabel(status)}
      </span>
    </span>
  );
}
