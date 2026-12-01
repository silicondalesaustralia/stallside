import { HandoverMode } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { collectionGroupHref } from "@/lib/collections/collection-href";
import { loadCollectionPageGroups } from "@/lib/collections/load-page-groups";
import { dayKeyInTz } from "./range";
import type { CalendarEvent } from "./types";

const READONLY = {
  editable: false,
  durationEditable: false,
  rescheduleAction: null,
} as const;

/** One chip per pre-order / subscription batch day (not per pickup vs delivery). */
export async function projectCollectionBatchEvents(input: {
  ownerId: string;
  start: Date;
  end: Date;
  timeZone: string;
  standId?: string | null;
}): Promise<CalendarEvent[]> {
  const stands = input.standId
    ? [{ id: input.standId }]
    : await prisma.stand.findMany({
        where: { ownerId: input.ownerId, isActive: true },
        select: { id: true },
      });

  const events: CalendarEvent[] = [];

  for (const stand of stands) {
    const groups = await loadCollectionPageGroups(input.ownerId, stand.id);
    for (const group of groups) {
      if (group.orders.length === 0) continue;

      const byDay = new Map<
        string,
        { when: Date; pickups: number; deliveries: number }
      >();
      for (const order of group.orders) {
        if (!order.collectionAt) continue;
        if (order.collectionAt < input.start || order.collectionAt >= input.end) {
          continue;
        }
        const dk = dayKeyInTz(order.collectionAt, input.timeZone);
        const row = byDay.get(dk) ?? {
          when: order.collectionAt,
          pickups: 0,
          deliveries: 0,
        };
        if (order.handoverMode === HandoverMode.DELIVER) row.deliveries += 1;
        else row.pickups += 1;
        if (order.collectionAt < row.when) row.when = order.collectionAt;
        byDay.set(dk, row);
      }

      for (const [dk, row] of byDay) {
        const parts: string[] = [];
        if (row.pickups > 0) {
          parts.push(
            `${row.pickups} pickup${row.pickups === 1 ? "" : "s"}`,
          );
        }
        if (row.deliveries > 0) {
          parts.push(
            `${row.deliveries} ${row.deliveries === 1 ? "delivery" : "deliveries"}`,
          );
        }
        const orderCount = row.pickups + row.deliveries;
        events.push({
          id: `batch:${group.key}:${dk}`,
          type: "batch",
          title: group.title,
          startsAt: row.when,
          endsAt: null,
          allDay: true,
          status: null,
          sourceType: "collection_batch",
          sourceId: `${group.key}:${dk}`,
          href: collectionGroupHref(group.key),
          editHref: null,
          location: null,
          summary: parts.join(" · ") || `${orderCount} orders`,
          dayKey: dk,
          sortKey: row.when.toISOString(),
          metadata: {
            groupKey: group.key,
            orderCount,
            kind: "batch",
          },
          ...READONLY,
        });
      }
    }
  }

  return events;
}
