import assert from "node:assert/strict";
import test from "node:test";
import {
  calendarBatchHref,
  collectionBatchCalendarItemId,
  collectionGroupHref,
  collectionsDayHref,
  groupMatchesDay,
  hrefForCollectionOrders,
  primaryCollectionDayKey,
} from "./collection-href";

test("hrefForCollectionOrders prefers a single matching group", () => {
  assert.equal(
    hrefForCollectionOrders(
      ["a", "b"],
      [
        { key: "page-1", orders: [{ id: "a" }, { id: "b" }] },
        { key: "page-2", orders: [{ id: "c" }] },
      ],
      "2026-12-04",
    ),
    collectionGroupHref("page-1"),
  );
});

test("hrefForCollectionOrders uses day filter when orders span groups", () => {
  assert.equal(
    hrefForCollectionOrders(
      ["a", "c"],
      [
        { key: "page-1", orders: [{ id: "a" }] },
        { key: "sub-offer", orders: [{ id: "c" }] },
      ],
      "2026-12-04",
    ),
    collectionsDayHref("2026-12-04"),
  );
});

test("groupMatchesDay uses the stand timezone day key", () => {
  assert.equal(
    groupMatchesDay(
      { orders: [{ collectionAt: new Date("2026-12-03T22:00:00.000Z") }] },
      "2026-12-04",
      "Australia/Adelaide",
    ),
    true,
  );
  assert.equal(
    groupMatchesDay({ orders: [{ collectionAt: null }] }, "2026-12-04", "Australia/Adelaide"),
    false,
  );
});

test("calendarBatchHref opens the matching calendar chip", () => {
  const href = calendarBatchHref("page-1", "2026-12-04");
  assert.equal(
    href,
    `/dashboard/calendar?view=month&date=2026-12-04&calendarEventId=${encodeURIComponent(
      collectionBatchCalendarItemId("page-1", "2026-12-04"),
    )}`,
  );
});

test("primaryCollectionDayKey picks the earliest order day", () => {
  assert.equal(
    primaryCollectionDayKey(
      {
        orders: [
          { collectionAt: new Date("2026-12-05T02:00:00.000Z") },
          { collectionAt: new Date("2026-12-03T22:00:00.000Z") },
        ],
      },
      "Australia/Adelaide",
    ),
    "2026-12-04",
  );
});
