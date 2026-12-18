import assert from "node:assert/strict";
import { test } from "node:test";
import { selfHostedFontHrefs, toSelfHostedFontHref } from "./self-hosted-font-href";
import { googleFontsCssUrl, isAllowedGstaticUrl, rewriteFontCss } from "./site-fonts-proxy";

test("toSelfHostedFontHref rewrites Google CSS to same-origin proxy", () => {
  const href = toSelfHostedFontHref(
    "https://fonts.googleapis.com/css2?family=Inter:wght@400;600&display=swap",
  );
  assert.equal(href, "/api/site-fonts/css?family=Inter%3Awght%40400%3B600&display=swap");
});

test("selfHostedFontHrefs dedupes", () => {
  const a = "https://fonts.googleapis.com/css2?family=Inter&display=swap";
  assert.deepEqual(selfHostedFontHrefs([a, a, null]), ["/api/site-fonts/css?family=Inter&display=swap"]);
});

test("proxy helpers allow only gstatic and rewrite CSS urls", () => {
  const params = new URLSearchParams("family=Inter&display=swap");
  assert.equal(googleFontsCssUrl(params), "https://fonts.googleapis.com/css2?family=Inter&display=swap");
  assert.equal(isAllowedGstaticUrl("https://fonts.gstatic.com/s/inter/v1.woff2"), true);
  assert.equal(isAllowedGstaticUrl("https://evil.example/font.woff2"), false);
  assert.match(
    rewriteFontCss('src: url("https://fonts.gstatic.com/s/x.woff2")', "/api/site-fonts/file"),
    /\/api\/site-fonts\/file\?u=/,
  );
});
