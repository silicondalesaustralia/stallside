import Link from "next/link";
import { requireOwner } from "@/lib/session";
import NoBusinessYet from "@/components/NoBusinessYet";
import { resolveSelectedBusiness } from "@/lib/selected-business";
import { groupMatchesDay } from "@/lib/collections/collection-href";
import { resolveStandTimezone } from "@/lib/stand-timezone";
import CollectionsTable from "./CollectionsTable";
import { loadCollectionGroups } from "./load-collection-groups";

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

export default async function CollectionsPage({
  searchParams,
}: {
  searchParams: Promise<{ day?: string }>;
}) {
  const { owner } = await requireOwner();
  const { selected } = await resolveSelectedBusiness(owner.id);
  const dayRaw = (await searchParams).day?.trim() ?? "";
  const dayKey = DAY_KEY.test(dayRaw) ? dayRaw : null;

  if (!selected) {
    return (
      <main className="flex flex-col gap-8">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Pick Ups &amp; Delivery</h1>
        </div>
        <NoBusinessYet />
      </main>
    );
  }

  const { groups: allGroups } = await loadCollectionGroups(owner.id, selected);
  const timeZone = resolveStandTimezone(selected.timezone);
  const groups = dayKey
    ? allGroups.filter((g) => groupMatchesDay(g, dayKey, timeZone))
    : allGroups;

  return (
    <main className="flex flex-col gap-5">
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight">
          Pick Ups &amp; Delivery
        </h1>
        <p className="mt-1 text-[var(--muted)]">
          {dayKey
            ? `${groups.length} page${groups.length === 1 ? "" : "s"} collecting on ${dayKey} · ${selected.name}.`
            : `${groups.length} page${groups.length === 1 ? "" : "s"} in progress · ${selected.name}. Open one for the make list, packing list and printing.`}
        </p>
        {dayKey ? (
          <p className="mt-2 text-sm">
            <Link href="/dashboard/collections" className="underline">
              Show all pages
            </Link>
          </p>
        ) : null}
      </div>

      {groups.length === 0 ? (
        <p className="text-[var(--muted)]">
          {dayKey
            ? "No paid pre-order or subscription pages collect on that day."
            : "No paid pre-orders or subscription cycles upcoming or in the last 14 days."}
        </p>
      ) : (
        <CollectionsTable groups={groups} timeZone={timeZone} dayKey={dayKey} />
      )}
    </main>
  );
}
