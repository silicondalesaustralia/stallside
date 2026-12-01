import { dayKeyInTz } from "@/lib/calendar/range";

/** Detail page for one pre-order page / subscription cycle. */
export function collectionGroupHref(key: string): string {
  return `/dashboard/collections/${encodeURIComponent(key)}`;
}

/** Collections index filtered to groups that collect on this calendar day (YYYY-MM-DD). */
export function collectionsDayHref(dayKey: string): string {
  return `/dashboard/collections?day=${encodeURIComponent(dayKey)}`;
}

/** Unified calendar item id for a batch chip (matches eventToUnifiedItem). */
export function collectionBatchCalendarItemId(
  groupKey: string,
  dayKey: string,
): string {
  return `event:batch:${groupKey}:${dayKey}`;
}

/** Open the ops calendar with that batch chip selected. */
export function calendarBatchHref(groupKey: string, dayKey: string): string {
  const params = new URLSearchParams({
    view: "month",
    date: dayKey,
    calendarEventId: collectionBatchCalendarItemId(groupKey, dayKey),
  });
  return `/dashboard/calendar?${params.toString()}`;
}

/** Earliest collection day for a group in the stand timezone. */
export function primaryCollectionDayKey(
  group: { orders: { collectionAt: Date | null }[] },
  timeZone: string,
): string | null {
  let best: Date | null = null;
  for (const order of group.orders) {
    if (!order.collectionAt) continue;
    if (!best || order.collectionAt < best) best = order.collectionAt;
  }
  return best ? dayKeyInTz(best, timeZone) : null;
}

export type CollectionGroupForHref = {
  key: string;
  orders: { id: string }[];
};

/**
 * Best Collections URL for a calendar chip's orders.
 * One matching group → that group; several or none → day filter on the index.
 */
export function hrefForCollectionOrders(
  orderIds: string[],
  groups: CollectionGroupForHref[],
  dayKey: string,
): string {
  const idSet = new Set(orderIds);
  const matching = groups
    .map((g) => ({
      key: g.key,
      count: g.orders.reduce((n, o) => n + (idSet.has(o.id) ? 1 : 0), 0),
    }))
    .filter((g) => g.count > 0)
    .sort((a, b) => b.count - a.count);

  if (matching.length === 1) return collectionGroupHref(matching[0].key);
  return collectionsDayHref(dayKey);
}

/** True when a group's collection time falls on the calendar day key in the stand timezone. */
export function groupMatchesDay(
  group: { orders: { collectionAt: Date | null }[] },
  dayKey: string,
  timeZone: string,
): boolean {
  return group.orders.some(
    (o) => o.collectionAt != null && dayKeyInTz(o.collectionAt, timeZone) === dayKey,
  );
}
