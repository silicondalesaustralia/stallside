"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { syncCalendarExports } from "@/lib/calendar-sync/export";
import { prisma } from "@/lib/prisma";
import { requireProOwnerWrite } from "@/lib/require-pro-owner";
import {
  rescheduleCalendarEvent,
  type RescheduleResult,
} from "@/lib/calendar/reschedule";
import type { CalendarRescheduleAction } from "@/lib/calendar/types";

function revalidateCalendar(ownerId: string) {
  revalidatePath("/dashboard/calendar");
  revalidatePath("/dashboard/operate");
  after(async () => {
    try {
      await syncCalendarExports(ownerId);
    } catch (err) {
      console.error("[calendar] export after change failed", err);
    }
  });
}

export async function rescheduleCalendarEventAction(input: {
  rescheduleAction: CalendarRescheduleAction;
  sourceId: string;
  startsAt: string;
  endsAt: string | null;
  allDay: boolean;
  metadata?: Record<string, string | number | boolean | null>;
}): Promise<RescheduleResult> {
  const { owner } = await requireProOwnerWrite();

  const startsAt = new Date(input.startsAt);
  if (Number.isNaN(startsAt.getTime())) {
    return { ok: false, error: "Invalid start time." };
  }

  const endsAt = input.endsAt ? new Date(input.endsAt) : null;
  if (endsAt && Number.isNaN(endsAt.getTime())) {
    return { ok: false, error: "Invalid end time." };
  }

  const result = await rescheduleCalendarEvent({
    ownerId: owner.id,
    action: input.rescheduleAction,
    sourceId: input.sourceId,
    startsAt,
    endsAt,
    allDay: input.allDay,
    metadata: input.metadata,
  });

  if (result.ok) {
    revalidatePath("/dashboard/menus");
    revalidatePath("/dashboard/events");
    revalidatePath("/dashboard/forms");
    revalidatePath("/dashboard/fulfilment");
    revalidateCalendar(owner.id);
  }

  return result;
}

export type CalendarNoteSaveResult =
  | { ok: true; id: string }
  | { ok: false; error: string };

/** Free-standing custom chip on a day. */
export async function createCalendarNoteAction(input: {
  dayKey: string;
  title: string;
  notes?: string;
  comment?: string;
  standId?: string | null;
}): Promise<CalendarNoteSaveResult> {
  const { owner } = await requireProOwnerWrite();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dayKey)) {
    return { ok: false, error: "Invalid day." };
  }
  const title = input.title.trim();
  if (!title) return { ok: false, error: "Title is required." };

  const note = await prisma.calendarNote.create({
    data: {
      ownerId: owner.id,
      standId: input.standId ?? null,
      dayKey: input.dayKey,
      title,
      notes: input.notes?.trim() || null,
      comment: input.comment?.trim() || null,
    },
    select: { id: true },
  });
  revalidateCalendar(owner.id);
  return { ok: true, id: note.id };
}

/** Update a custom note, or set title/comment/notes on a batch chip. */
export async function saveCalendarNoteAction(input: {
  noteId?: string | null;
  bindSourceType?: string | null;
  bindSourceId?: string | null;
  dayKey: string;
  title: string;
  notes?: string;
  comment?: string;
  standId?: string | null;
}): Promise<CalendarNoteSaveResult> {
  const { owner } = await requireProOwnerWrite();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dayKey)) {
    return { ok: false, error: "Invalid day." };
  }
  const title = input.title.trim();
  if (!title) return { ok: false, error: "Title is required." };

  const data = {
    dayKey: input.dayKey,
    title,
    notes: input.notes?.trim() || null,
    comment: input.comment?.trim() || null,
    standId: input.standId ?? null,
    bindSourceType: input.bindSourceType ?? null,
    bindSourceId: input.bindSourceId ?? null,
  };

  if (input.noteId) {
    const existing = await prisma.calendarNote.findFirst({
      where: { id: input.noteId, ownerId: owner.id },
      select: { id: true },
    });
    if (!existing) return { ok: false, error: "Note not found." };
    await prisma.calendarNote.update({ where: { id: existing.id }, data });
    revalidateCalendar(owner.id);
    return { ok: true, id: existing.id };
  }

  if (input.bindSourceType && input.bindSourceId) {
    const existing = await prisma.calendarNote.findFirst({
      where: {
        ownerId: owner.id,
        bindSourceType: input.bindSourceType,
        bindSourceId: input.bindSourceId,
      },
      select: { id: true },
    });
    if (existing) {
      await prisma.calendarNote.update({ where: { id: existing.id }, data });
      revalidateCalendar(owner.id);
      return { ok: true, id: existing.id };
    }
  }

  const created = await prisma.calendarNote.create({
    data: { ownerId: owner.id, ...data },
    select: { id: true },
  });
  revalidateCalendar(owner.id);
  return { ok: true, id: created.id };
}

export async function deleteCalendarNoteAction(
  noteId: string,
): Promise<RescheduleResult> {
  const { owner } = await requireProOwnerWrite();
  const existing = await prisma.calendarNote.findFirst({
    where: { id: noteId, ownerId: owner.id },
    select: { id: true },
  });
  if (!existing) return { ok: false, error: "Note not found." };
  await prisma.calendarNote.delete({ where: { id: existing.id } });
  revalidateCalendar(owner.id);
  return { ok: true };
}
