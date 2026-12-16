import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { checkTrackingInstall } from "./install-check";
import { DEFAULT_STOREFRONT_TRACKING } from "../types";

describe("checkTrackingInstall", () => {
  it("finds Stitchstack by script id and escaped script src", async () => {
    const scriptSrc =
      "https://stitchstack.app/api/attribution/script?orgId=o1&siteId=s1&viewId=v1";
    const html = `<html><head><script async id="vendl-stitchstack-pixel" src="${scriptSrc.replace(/&/g, "&amp;")}"></script></head></html>`;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(html, { status: 200 })) as typeof fetch;
    try {
      const result = await checkTrackingInstall(
        "https://eggs.example/",
        DEFAULT_STOREFRONT_TRACKING,
        { scriptSrc },
      );
      assert.equal(result.ok, true);
      if (!result.ok) return;
      assert.equal(result.lines.length, 1);
      assert.equal(result.lines[0]?.label, "Stitchstack Analytics");
      assert.equal(result.lines[0]?.ok, true);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("reports missing Stitchstack when the script is absent", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response("<html><head></head></html>", { status: 200 })) as typeof fetch;
    try {
      const result = await checkTrackingInstall(
        "https://eggs.example/",
        { ...DEFAULT_STOREFRONT_TRACKING, ids: { metaPixelId: "123456789012345" } },
        { scriptSrc: "https://stitchstack.app/api/attribution/script?orgId=o&siteId=s" },
      );
      assert.equal(result.ok, true);
      if (!result.ok) return;
      const stitch = result.lines.find((l) => l.label === "Stitchstack Analytics");
      const meta = result.lines.find((l) => l.label === "Meta (Facebook) Pixel");
      assert.equal(stitch?.ok, false);
      assert.equal(meta?.ok, false);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
