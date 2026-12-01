import { prisma } from "@/lib/prisma";
import { dayKeyInTz } from "./range";
import type { CalendarEvent } from "./types";

export type CalendarNoteRow = {
  id: string;
  standId: string | null;
  dayKey: string;
  startsAt: Date | null;
  bindSourceType: string | null;
  bindSourceId: string | null;
  title: string | null;
  notes: string | null;
  comment: string | null;
};

export async function loadCalendarNotes(input: {
  ownerId: string;
  start: Date;
  end: Date;
  timeZone: string;
  standId?: string | null;
}): Promise<CalendarNoteRow[]> {
  const startKey = dayKeyInTz(input.start, input.timeZone);
  const endExclusive = new Date(input.end);
  endExclusive.setMilliseconds(endExclusive.getMilliseconds() - 1);
  const endKey = dayKeyInTz(endExclusive, input.timeZone);

  return prisma.calendarNote.findMany({
    where: {
      ownerId: input.ownerId,
      dayKey: { gte: startKey, lte: endKey },
      ...(input.standId
        ? { OR: [{ standId: input.standId }, { standId: null }] }
        : {}),
    },
    select: {
      id: true,
      standId: true,
      dayKey: true,
      startsAt: true,
      bindSourceType: true,
      bindSourceId: true,
      title: true,
      notes: true,
      comment: true,
    },
  });
}

/** Free-standing custom chips (not bound to a batch). */
export function projectCustomNoteEvents(
  notes: CalendarNoteRow[],
  timeZone: string,
): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  for (const note of notes) {
    if (note.bindSourceType || note.bindSourceId) continue;
    const startsAt =
      note.startsAt ?? new Date(`${note.dayKey}T12:00:00.000Z`);
    events.push({
      id: `note:${note.id}`,
      type: "note",
      title: note.title?.trim() || "Note",
      startsAt,
      endsAt: null,
      allDay: !note.startsAt,
      status: null,
      sourceType: "calendar_note",
      sourceId: note.id,
      href: "",
      editHref: null,
      location: null,
      summary: note.notes?.trim() || null,
      dayKey: note.dayKey || dayKeyInTz(startsAt, timeZone),
      sortKey: startsAt.toISOString(),
      metadata: {
        kind: "note",
        noteId: note.id,
        comment: note.comment,
        notes: note.notes,
      },
      editable: true,
      durationEditable: false,
      rescheduleAction: "calendar_note",
    });
  }
  return events;
}

/** Apply title / comment / notes overrides onto batch chips. */
export function applyBatchNoteOverrides(
  events: CalendarEvent[],
  notes: CalendarNoteRow[],
): CalendarEvent[] {
  const byBind = new Map<string, CalendarNoteRow>();
  for (const note of notes) {
    if (note.bindSourceType !== "collection_batch" || !note.bindSourceId) {
      continue;
    }
    byBind.set(note.bindSourceId, note);
  }

  return events.map((event) => {
    if (event.type !== "batch") return event;
    const note = byBind.get(event.sourceId);
    if (!note) return event;
    return {
      ...event,
      title: note.title?.trim() || event.title,
      metadata: {
        ...event.metadata,
        noteId: note.id,
        comment: note.comment,
        notes: note.notes,
        titleOverride: note.title,
      },
    };
  });
}
