import { resolveStandTimezone } from "@/lib/stand-timezone";
import { projectExternalCalendarEvents } from "@/lib/calendar-sync/import";
import { dedupeCalendarEvents, filterCalendarTypes } from "./dedupe";
import { projectCollectionBatchEvents } from "./project-batches";
import {
  applyBatchNoteOverrides,
  loadCalendarNotes,
  projectCustomNoteEvents,
} from "./project-notes";
import type { CalendarEvent, CalendarEventType } from "./types";

export type LoadCalendarInput = {
  ownerId: string;
  start: Date;
  end: Date;
  timeZone?: string;
  standId?: string | null;
  types?: CalendarEventType[] | null;
  /** Owner's own Google / Outlook events (live provider call; calendar page only). */
  includeExternal?: boolean;
};

/**
 * Calendar shows batch chips (pre-order / subscription days with paid orders)
 * plus custom notes. Pickup/delivery rows stay inside those batches.
 */
export async function loadCalendarEvents(
  input: LoadCalendarInput,
): Promise<CalendarEvent[]> {
  const timeZone = resolveStandTimezone(input.timeZone);
  const base = {
    ownerId: input.ownerId,
    start: input.start,
    end: input.end,
    timeZone,
    standId: input.standId,
  };

  const [batches, notes, external] = await Promise.all([
    projectCollectionBatchEvents(base),
    loadCalendarNotes(base),
    input.includeExternal ? projectExternalCalendarEvents(base) : Promise.resolve([]),
  ]);

  const withOverrides = applyBatchNoteOverrides(batches, notes);
  const customNotes = projectCustomNoteEvents(notes, timeZone);

  const merged = dedupeCalendarEvents([
    ...withOverrides,
    ...customNotes,
    ...external,
  ]);

  return filterCalendarTypes(merged, input.types ?? null);
}

/** Next few headline items for Operate home (no duplicate queries logic). */
export async function loadComingUpSummary(input: {
  ownerId: string;
  timeZone: string;
  standId?: string | null;
  limit?: number;
}): Promise<{ lines: string[]; eventCount: number }> {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 7);

  const events = await loadCalendarEvents({
    ownerId: input.ownerId,
    start,
    end,
    timeZone: input.timeZone,
    standId: input.standId,
  });

  const limit = input.limit ?? 5;
  const lines = events.slice(0, limit).map((e) => e.title);
  return { lines, eventCount: events.length };
}
