import Link from "next/link";
import { Suspense } from "react";
import CalendarConnectorsView from "@/components/connectors/CalendarConnectorsView";
import UnifiedCalendar from "@/components/unified-calendar/UnifiedCalendar";
import {
  loadUnifiedCalendar,
  type UnifiedCalendarSearchParams,
} from "@/lib/unified-calendar/loadUnifiedCalendar";

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<UnifiedCalendarSearchParams>;
}) {
  const data = await loadUnifiedCalendar(await searchParams);

  return (
    <main className="flex flex-col gap-6">
      <div>
        <p className="text-sm text-[var(--muted)]">
          <Link href="/dashboard/operate" className="underline">
            Operate
          </Link>
        </p>
        <h1 className="mt-1 font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight">
          Calendar
        </h1>
        <p className="mt-1 text-[var(--muted)]">
          {data.businessName
            ? `${data.businessName} · one chip per pre-order or subscription batch.`
            : "One chip per pre-order or subscription batch."}{" "}
          Click opens Pick Ups & Delivery. Add your own notes anytime.
        </p>
      </div>

      <Suspense fallback={<div className="dash-card h-96 animate-pulse" />}>
        <UnifiedCalendar {...data} />
      </Suspense>

      <CalendarConnectorsView integrationsPath="/dashboard/calendar" embedded />
    </main>
  );
}
