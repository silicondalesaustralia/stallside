/** Plain-language status chip for SMS history / overview. */

export function smsModeLabel(provider: string): { label: string; tone: "practice" | "test" | "live" } {
  if (provider === "DRY_RUN") return { label: "Practice", tone: "practice" };
  if (provider === "TWILIO") return { label: "Live", tone: "live" };
  return { label: provider, tone: "test" };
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
    default:
      return status;
  }
}

export default function SmsStatusChip({
  provider,
  status,
}: {
  provider: string;
  status: string;
}) {
  const mode = smsModeLabel(provider);
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span
        className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
          mode.tone === "practice"
            ? "bg-amber-50 text-amber-900 outline outline-amber-200"
            : mode.tone === "live"
              ? "bg-emerald-50 text-emerald-900 outline outline-emerald-200"
              : "bg-[var(--wash)] text-[var(--ink)] outline outline-[var(--line)]"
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
