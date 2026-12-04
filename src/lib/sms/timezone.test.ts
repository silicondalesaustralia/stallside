import assert from "node:assert/strict";
import test from "node:test";
import { formatWallClockInZone, wallClockToUtc } from "./timezone";

test("wallClockToUtc converts Adelaide evening to UTC", () => {
  const utc = wallClockToUtc("2026-01-15T18:30", "Australia/Adelaide");
  assert.ok(utc);
  // ACDT = UTC+10:30 in January
  assert.equal(utc!.toISOString(), "2026-01-15T08:00:00.000Z");
});

test("formatWallClockInZone round-trips", () => {
  const utc = new Date("2026-01-15T08:00:00.000Z");
  const local = formatWallClockInZone(utc, "Australia/Adelaide");
  assert.equal(local, "2026-01-15T18:30");
});
