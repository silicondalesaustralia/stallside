import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { needsStitchstackOrderBackfill } from "./stitchstack-sync-meta";

describe("needsStitchstackOrderBackfill", () => {
  it("is false when Analytics is not connected", () => {
    assert.equal(needsStitchstackOrderBackfill(null), false);
    assert.equal(needsStitchstackOrderBackfill({}), false);
  });

  it("is true when pixel exists without order watermark", () => {
    assert.equal(
      needsStitchstackOrderBackfill({
        orgId: "o",
        siteId: "s",
        viewId: "v",
        enabled: true,
        scriptSrc: "https://stitchstack.app/api/attribution/script?orgId=o&siteId=s",
      }),
      true,
    );
  });

  it("is false after a successful order sync watermark", () => {
    assert.equal(
      needsStitchstackOrderBackfill({
        orgId: "o",
        siteId: "s",
        viewId: "v",
        enabled: true,
        scriptSrc: "https://stitchstack.app/api/attribution/script?orgId=o&siteId=s",
        lastOrderSyncAt: "2026-12-14T00:00:00.000Z",
      }),
      false,
    );
  });
});
