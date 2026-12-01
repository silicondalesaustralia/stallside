import { prisma } from "@/lib/prisma";
import { formatPickupWindowLabel } from "@/lib/fulfilment/window-format";
import { dayKeyInTz } from "./range";
import {
  expandDeliveryZoneInstances,
  expandPickupWindowInstances,
} from "./expand-windows";
import type { CalendarEvent } from "./types";

export async function projectFulfilmentWindowEvents(input: {
  ownerId: string;
  start: Date;
  end: Date;
  timeZone: string;
  standId?: string | null;
}): Promise<CalendarEvent[]> {
  const [pickupWindows, deliveryZones] = await Promise.all([
    prisma.pickupWindow.findMany({
      where: {
        ownerId: input.ownerId,
        isActive: true,
        ...(input.standId
          ? { pickupLocation: { standId: input.standId } }
          : {}),
      },
      select: {
        id: true,
        label: true,
        recurrence: true,
        timezone: true,
        weekday: true,
        startTimeMin: true,
        endTimeMin: true,
        startsAt: true,
        endsAt: true,
        pickupLocation: { select: { publicLabel: true, name: true } },
      },
    }),
    prisma.deliveryZone.findMany({
      where: {
        ownerId: input.ownerId,
        isActive: true,
        // Delivery zones are owner-scoped; when a business is selected, only
        // show zones linked to that stand's fulfilment options.
        ...(input.standId
          ? { fulfilmentOptions: { some: { standId: input.standId } } }
          : {}),
      },
      select: {
        id: true,
        name: true,
        timezone: true,
        weekday: true,
        startTimeMin: true,
        endTimeMin: true,
      },
    }),
  ]);

  const events: CalendarEvent[] = [];

  for (const w of pickupWindows) {
    const label =
      w.label?.trim() ||
      w.pickupLocation?.publicLabel ||
      w.pickupLocation?.name ||
      formatPickupWindowLabel(w);
    for (const inst of expandPickupWindowInstances(w, input.start, input.end)) {
      const dk = dayKeyInTz(inst.startsAt, w.timezone);
      events.push({
        id: `pickup_win:${inst.instanceId}`,
        type: "pickup",
        // Lead with Window so truncated month chips still read as schedule, not orders.
        title: `Window · ${label}`,
        startsAt: inst.startsAt,
        endsAt: inst.endsAt,
        allDay: false,
        status: null,
        sourceType: "pickup_window",
        sourceId: w.id,
        // Schedule template only — drag on the calendar to edit; do not open Collections.
        href: "",
        editHref: null,
        location: w.pickupLocation?.publicLabel ?? null,
        summary: "Recurring schedule (not paid orders)",
        dayKey: dk,
        sortKey: inst.startsAt.toISOString(),
        metadata: { instanceKey: inst.instanceId, kind: "window" },
        editable: true,
        durationEditable: true,
        rescheduleAction: "pickup_window",
      });
    }
  }

  for (const z of deliveryZones) {
    for (const inst of expandDeliveryZoneInstances(z, input.start, input.end)) {
      const dk = dayKeyInTz(inst.startsAt, z.timezone);
      events.push({
        id: `delivery_win:${inst.instanceId}`,
        type: "delivery",
        title: `Window · ${z.name}`,
        startsAt: inst.startsAt,
        endsAt: inst.endsAt,
        allDay: false,
        status: null,
        sourceType: "delivery_zone",
        sourceId: z.id,
        href: "",
        editHref: null,
        location: null,
        summary: "Recurring schedule (not paid orders)",
        dayKey: dk,
        sortKey: inst.startsAt.toISOString(),
        metadata: { instanceKey: inst.instanceId, kind: "window" },
        editable: true,
        durationEditable: true,
        rescheduleAction: "delivery_zone",
      });
    }
  }

  return events;
}
