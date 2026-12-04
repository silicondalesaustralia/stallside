import Link from "next/link";
import type { SmsOverviewStats } from "@/lib/sms/stats";
import SmsStatusChip from "./SmsStatusLabel";

type RecentRow = {
  id: string;
  toE164: string;
  body: string;
  purpose: string;
  provider: string;
  status: string;
  segmentCount: number;
  createdAt: string;
  customerName: string | null;
  attribution?: string | null;
  idempotencyKey?: string | null;
};

export default function SmsOverviewPanel({
  practiceCreditsUsed,
  practiceCreditsRemaining,
  stats,
  recent,
  eligibleCount,
}: {
  /** Simulated practice credits deducted (from stored practice messages). */
  practiceCreditsUsed: number;
  /** Simulated practice credits still available this month. */
  practiceCreditsRemaining: number;
  stats: SmsOverviewStats;
  recent: RecentRow[];
  eligibleCount: number;
}) {
  const empty = stats.totalMessages === 0;

  return (
    <div className="flex flex-col gap-6">
      <section className="dash-card flex flex-col gap-4 px-5 py-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">
              Practice mode · not sent to phones
            </p>
            <h2 className="mt-1 text-xl font-semibold">Text your customers</h2>
            <p className="mt-2 text-sm text-[var(--muted)]">
              Write a short text, see how many SMS credits it uses, and save a practice send.
              Nothing goes out over the phone network while practice mode is on.
            </p>
          </div>
          <Link
            href="/dashboard/communication?tab=sms&sms=compose"
            className="rounded-full bg-[var(--field)] px-4 py-2 text-sm font-semibold text-[var(--ink-on-dark)]"
          >
            Create SMS
          </Link>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat
            label="Practice credits left"
            value={practiceCreditsRemaining.toLocaleString("en-AU")}
            hint={`${practiceCreditsUsed.toLocaleString("en-AU")} practice credits used`}
          />
          <Stat
            label="Ready for marketing texts"
            value={eligibleCount.toLocaleString("en-AU")}
            hint="Valid phone + opt-in, not blocked"
          />
          <Stat
            label="Practice messages"
            value={stats.practiceMessages.toLocaleString("en-AU")}
            hint={`${stats.testMessages} controlled test · ${stats.liveMessages} live`}
          />
          <Stat
            label="Delivered (live)"
            value={stats.delivered.toLocaleString("en-AU")}
            hint={
              stats.liveMessages + stats.testMessages === 0
                ? "No live or test texts yet"
                : `${stats.failed} failed`
            }
          />
        </div>

        <div className="rounded-lg bg-[var(--wash)] px-4 py-3 text-sm text-[var(--muted)]">
          <p>
            <span className="font-medium text-[var(--ink)]">Practice credits</span> are simulated
            for trying the feature — they are not a paid plan and do not touch live SMS credits.
            Controlled test and live activity stay labelled separately in History.
          </p>
          <p className="mt-2">
            <Link
              href="/dashboard/communication?tab=sms&sms=credits"
              className="font-medium text-[var(--ink)] underline-offset-2 hover:underline"
            >
              View commercial SMS credits
            </Link>{" "}
            (balances, reset date, purchase UI — purchasing stays off until approval).
          </p>
        </div>
      </section>

      <section className="dash-card flex flex-col gap-3 px-5 py-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold">Recent activity</h3>
          <Link
            href="/dashboard/communication?tab=sms&sms=history"
            className="text-sm font-medium text-[var(--muted)] underline-offset-2 hover:underline"
          >
            View history
          </Link>
        </div>
        {empty ? (
          <div className="rounded-lg border border-dashed border-[var(--line)] px-4 py-10 text-center">
            <p className="text-sm font-medium">No texts yet</p>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Create a practice SMS to see how it will look on a customer’s phone.
            </p>
            <Link
              href="/dashboard/communication?tab=sms&sms=compose"
              className="mt-4 inline-block text-sm font-semibold underline"
            >
              Create your first SMS
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-[var(--line)]">
            {recent.map((m) => (
              <li
                key={m.id}
                className="flex flex-col gap-1 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <SmsStatusChip
                      provider={m.provider}
                      status={m.status}
                      attribution={m.attribution}
                      idempotencyKey={m.idempotencyKey}
                    />
                    <span className="text-xs text-[var(--muted)]">
                      {m.purpose === "MARKETING" ? "Marketing" : "Order update"}
                    </span>
                  </div>
                  <p className="mt-1 font-medium">
                    {m.customerName?.trim() || "Customer"}{" "}
                    <span className="font-normal text-[var(--muted)]">· {m.toE164}</span>
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-sm text-[var(--muted)]">{m.body}</p>
                </div>
                <p className="shrink-0 text-xs text-[var(--muted)]">
                  {m.segmentCount} SMS credit{m.segmentCount === 1 ? "" : "s"} ·{" "}
                  {new Date(m.createdAt).toLocaleString("en-AU", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="rounded-lg border border-[var(--line)] bg-white px-4 py-3">
      <p className="text-xs font-medium text-[var(--muted)]">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight">{value}</p>
      <p className="mt-1 text-xs text-[var(--muted)]">{hint}</p>
    </div>
  );
}
