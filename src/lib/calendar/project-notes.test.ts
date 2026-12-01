import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  applyBatchNoteOverrides,
  projectCustomNoteEvents,
  type CalendarNoteRow,
} from "./project-notes";
import type { CalendarEvent } from "./types";

function batch(partial: Partial<CalendarEvent> & Pick<CalendarEvent, "id" | "sourceId">): CalendarEvent {
  return {
    type: "batch",
    title: "Friday bake",
    startsAt: new Date("2026-12-04T00:00:00.000Z"),
    endsAt: null,
    allDay: true,
    status: null,
    sourceType: "collection_batch",
    href: "/dashboard/collections/abc",
    editHref: null,
    location: null,
    summary: "5 pickups",
    dayKey: "2026-12-04",
    sortKey: "0",
    metadata: { kind: "batch" },
    editable: false,
    durationEditable: false,
    rescheduleAction: null,
    ...partial,
  };
}

describe("calendar notes", () => {
  it("projects unbound notes as custom chips", () => {
    const notes: CalendarNoteRow[] = [
      {
        id: "n1",
        standId: null,
        dayKey: "2026-12-04",
        startsAt: null,
        bindSourceType: null,
        bindSourceId: null,
        title: "Flour delivery",
        notes: "Check bags",
        comment: "TODO",
      },
    ];
    const events = projectCustomNoteEvents(notes, "Australia/Adelaide");
    assert.equal(events.length, 1);
    assert.equal(events[0].type, "note");
    assert.equal(events[0].title, "Flour delivery");
    assert.equal(events[0].metadata.comment, "TODO");
  });

  it("applies title and comment overrides to batch chips", () => {
    const events = [
      batch({ id: "batch:page:2026-12-04", sourceId: "page:2026-12-04" }),
    ];
    const notes: CalendarNoteRow[] = [
      {
        id: "n2",
        standId: null,
        dayKey: "2026-12-04",
        startsAt: null,
        bindSourceType: "collection_batch",
        bindSourceId: "page:2026-12-04",
        title: "Bake day",
        notes: "Extra trays",
        comment: "rush",
      },
    ];
    const out = applyBatchNoteOverrides(events, notes);
    assert.equal(out[0].title, "Bake day");
    assert.equal(out[0].summary, "5 pickups");
    assert.equal(out[0].metadata.comment, "rush");
    assert.equal(out[0].metadata.noteId, "n2");
  });
});
