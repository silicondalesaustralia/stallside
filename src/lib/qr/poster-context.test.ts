import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_CTA, type PosterStandDefaults } from "./poster";
import {
  defaultsForKind,
  productBundleLines,
  resolvePosterForTarget,
} from "./poster-kind";

const stand: PosterStandDefaults = {
  name: "Hilltop Eggs",
  locationLabel: "Gate on Example Rd",
  qrCallout: null,
  qrSignMessage: "<p>Scan to pay</p>",
  description: null,
  posterShowCta: true,
  posterCtaText: null,
  posterShowInstructions: true,
  posterShowBundles: true,
  posterShowFirstOrder: true,
  posterShowFreshness: false,
  posterShowHowItWorks: false,
};

test("defaultsForKind scopes CTAs and section flags by destination", () => {
  assert.equal(defaultsForKind("home").defaultCta, DEFAULT_CTA);
  assert.equal(defaultsForKind("home").canShowBundles, true);
  assert.match(defaultsForKind("home").defaultSignMessage, /browse and pay/);

  assert.equal(defaultsForKind("product").defaultCta, "SCAN TO BUY");
  assert.equal(defaultsForKind("product").canShowBundles, true);
  assert.match(defaultsForKind("product").defaultSignMessage, /buy this item/);

  assert.equal(defaultsForKind("category").defaultCta, "SCAN TO BROWSE");
  assert.equal(defaultsForKind("category").canShowBundles, false);
  assert.equal(defaultsForKind("category").canShowFreshness, false);

  assert.equal(defaultsForKind("page").defaultCta, "SCAN TO OPEN");
  assert.equal(defaultsForKind("cart").canShowBundles, false);
  assert.equal(defaultsForKind("menu").defaultSignMessage, "Scan to open this page.");
});

test("productBundleLines only formats the given product's tiers", () => {
  const lines = productBundleLines(
    "Gardeners Soap",
    [
      { qty: 2, totalCents: 2200 },
      { qty: 4, totalCents: 4000 },
    ],
    "AUD",
  );
  assert.equal(lines.length, 1);
  assert.match(lines[0]!, /Gardeners Soap/);
  assert.match(lines[0]!, /2×/);
  assert.equal(productBundleLines("X", null, "AUD").length, 0);
});

test("resolvePosterForTarget seeds kind CTA until the QR saves its own", () => {
  const seeded = resolvePosterForTarget(null, stand, "SCAN TO BUY");
  assert.equal(seeded.ctaText, "SCAN TO BUY");
  assert.equal(seeded.title, "Hilltop Eggs");
  assert.equal(seeded.showBundles, true);

  const kept = resolvePosterForTarget({ ctaText: "BUY FRESH EGGS" }, stand, "SCAN TO BUY");
  assert.equal(kept.ctaText, "BUY FRESH EGGS");

  const partial = resolvePosterForTarget({ title: "Fridge sign" }, stand, "SCAN TO BROWSE");
  assert.equal(partial.title, "Fridge sign");
  assert.equal(partial.ctaText, "SCAN TO BROWSE");
});
