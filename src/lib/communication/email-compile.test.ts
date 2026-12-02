import assert from "node:assert/strict";
import { test } from "node:test";
import { compileEmailDocument } from "./email-compile";
import {
  createDefaultDocument,
  documentFromLegacyFields,
  newBlockId,
  parseEmailDocument,
} from "./email-document";

const opts = { businessName: "Green Valley" };

test("default document compiles with width 600 and footer", () => {
  const html = compileEmailDocument(createDefaultDocument(), opts);
  assert.match(html, /width="600"/);
  assert.match(html, /Green Valley/);
  assert.match(html, /\{\{UNSUB_URL\}\}/);
});

test("unsubHref replaces placeholder", () => {
  const html = compileEmailDocument(createDefaultDocument(), { ...opts, unsubHref: "https://x.test/u?a=1&b=2" });
  assert.ok(!html.includes("{{UNSUB_URL}}"));
  assert.match(html, /https:\/\/x\.test\/u\?a=1&amp;b=2/);
});

test("button is a bulletproof table with brand colours", () => {
  const html = compileEmailDocument(
    {
      version: 1,
      brand: { buttonColor: "#112233" },
      blocks: [{ id: newBlockId(), type: "button", label: "Go", url: "https://shop.test" }],
    },
    opts,
  );
  assert.match(html, /<table[^>]*>\s*<tr><td align="center" bgcolor="#112233"/);
  assert.match(html, /<a href="https:\/\/shop\.test"/);
});

test("text is sanitized, unsafe buttons dropped", () => {
  const html = compileEmailDocument(
    {
      version: 1,
      blocks: [
        { id: "a", type: "text", html: "<p>Hi</p><script>alert(1)</script>" },
        { id: "b", type: "button", label: "Bad", url: "javascript:alert(1)" },
      ],
    },
    opts,
  );
  assert.ok(!html.includes("<script"));
  assert.ok(!html.includes("javascript:"));
});

test("products render from productViews", () => {
  const html = compileEmailDocument(
    { version: 1, blocks: [{ id: "p", type: "products", productIds: ["1", "missing"], columns: 2 }] },
    { ...opts, productViews: [{ id: "1", name: "Eggs", priceLabel: "$8.00", imageUrl: "https://i.test/e.jpg", href: "https://shop.test/p/1" }] },
  );
  assert.match(html, /Eggs/);
  assert.match(html, /\$8\.00/);
});

test("legacy fields convert and parse round-trips", () => {
  const doc = documentFromLegacyFields({ heading: "Hi", body: "Line", imageUrl: "https://i.test/a.jpg", ctaLabel: "Shop", ctaUrl: "https://s.test" });
  assert.deepEqual(doc.blocks.map((b) => b.type), ["hero", "text", "button"]);
  assert.deepEqual(parseEmailDocument(JSON.parse(JSON.stringify(doc))), doc);
  assert.equal(parseEmailDocument({ version: 2, blocks: [] }), null);
});
