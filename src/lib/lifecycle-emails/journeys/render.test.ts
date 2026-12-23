import assert from "node:assert/strict";
import { test } from "node:test";
import { journeyEmail } from "./catalog";
import { ctaHref, renderJourneyEmail } from "./render";

function render(key: string, over: Partial<{ name: string; currency: string; dfyLive: boolean }> = {}) {
  const email = journeyEmail(key);
  assert.ok(email, key);
  return renderJourneyEmail(email, { name: "Sam", currency: "AUD", dfyLive: false, ...over });
}

test("fee examples follow the owner's currency", () => {
  assert.match(render("free_d51"), /A\$1,000/);
  assert.match(render("free_d51", { currency: "GBP" }), /£1,000/);
  assert.match(render("free_d51", { currency: "NZD" }), /\$1,000/);
});

test("bold markers and signature render", () => {
  const html = render("free_d00");
  assert.doesNotMatch(html, /\*\*/);
  assert.match(html, /Co-Founder, Vendl/);
  assert.match(html, /Unsubscribe/);
});

test("Day-0 welcomes use one Add your first product button and no Skool CTA", () => {
  for (const key of ["free_d00", "pro_d00"] as const) {
    const html = render(key);
    assert.match(html, /Add your first product/);
    assert.match(html, /\/dashboard\/products\/new/);
    assert.doesNotMatch(html, /skool\.com/i);
    assert.doesNotMatch(html, /beta\.vendl\.app/i);
    assert.doesNotMatch(html, /Connect Square/i);
    assert.doesNotMatch(html, /I'm in/i);
  }
});

test("Day 3 Free email includes a tracked Skool join button", () => {
  const html = render("free_d03");
  assert.match(html, /Join the community on Skool/);
  assert.match(html, /skool\.com/i);
  assert.match(html, /Set up your payment options/);
  assert.doesNotMatch(html, /I'm in/i);
});

test("Done-For-You sentence only shows when live", () => {
  assert.doesNotMatch(render("pro_d12"), /don't have time to build one/i);
  assert.match(render("pro_d12", { dfyLive: true }), /don't have time to build one/i);
});

test("names are escaped", () => {
  assert.doesNotMatch(render("free_d00", { name: "<b>x</b>" }), /<b>x<\/b>/);
});

test("absolute CTA links are kept", () => {
  assert.equal(ctaHref("https://www.skool.com/x"), "https://www.skool.com/x");
  assert.match(ctaHref("/dashboard"), /\/dashboard$/);
});

test("free_d10 describes the Free farmstand link, not a subdomain", () => {
  const html = render("free_d10");
  assert.match(html, /vendl\.app\/s\/your-business/);
  assert.doesNotMatch(html, /your-business\.vendl\.app/);
  assert.match(html, /publish when you.?re ready/i);
});

test("Social journey emails say coming soon (and SMS on free_d43)", () => {
  assert.match(render("free_d38"), /coming soon/i);
  assert.match(render("free_d43"), /coming soon/i);
  assert.match(render("free_d43"), /SMS/i);
  assert.match(render("pro_d23"), /coming soon/i);
  assert.match(render("pro_d23"), /SMS/i);
  assert.match(render("pro_d28"), /coming soon/i);
});
