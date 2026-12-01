import assert from "node:assert/strict";
import test from "node:test";
import {
  collectionGroupHref,
  collectionsDayHref,
  groupMatchesDay,
  hrefForCollectionOrders,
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
