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

test("default document compiles with fluid 600 shell and footer", () => {
  const html = compileEmailDocument(createDefaultDocument(), opts);
  assert.match(html, /max-width:600px/);
  assert.match(html, /width:100%/);
  assert.match(html, /Green Valley/);
  assert.match(html, /\{\{UNSUB_URL\}\}/);
  assert.match(html, /Macclesfield/);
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
  assert.match(html, /Shop/);
  assert.match(html, /object-fit:cover/);
  assert.match(html, /height:\d+px/);
  assert.match(html, /text-align:center/);
});

test("single-column product cards default to medium thumb size", () => {
  const html = compileEmailDocument(
    {
      version: 1,
      blocks: [{ id: "p", type: "products", productIds: ["1"], columns: 1 }],
    },
    {
      ...opts,
      productViews: [
        {
          id: "1",
          name: "Eggs",
          priceLabel: "$8.00",
          imageUrl: "https://i.test/e.jpg",
          href: "https://shop.test/p/1",
        },
      ],
    },
  );
  assert.match(html, /max-width:240px/);
  assert.match(html, /height:240px/);
});

test("product card imageSize overrides the thumb cap", () => {
  const html = compileEmailDocument(
    {
      version: 1,
      blocks: [{ id: "p", type: "products", productIds: ["1"], columns: 1, imageSize: "sm" }],
    },
    {
      ...opts,
      productViews: [
        {
          id: "1",
          name: "Eggs",
          priceLabel: "$8.00",
          imageUrl: "https://i.test/e.jpg",
          href: "https://shop.test/p/1",
        },
      ],
    },
  );
  assert.match(html, /max-width:160px/);
  assert.match(html, /height:160px/);
});

test("on-sale product cards show strikethrough and percent-off badge", () => {
  const html = compileEmailDocument(
    {
      version: 1,
      brand: { saleBadgeColor: "#aa3300", saleBadgeTextColor: "#ffee00" },
      blocks: [{ id: "p", type: "products", productIds: ["1"], columns: 1 }],
    },
    {
      ...opts,
      productViews: [
        {
          id: "1",
          name: "Honey",
          priceLabel: "$9.00",
          compareAtLabel: "$12.00",
          percentOff: 25,
          imageUrl: null,
          href: "https://shop.test/p/1",
        },
      ],
    },
  );
  assert.match(html, /text-decoration:line-through/);
  assert.match(html, /\$12\.00/);
  assert.match(html, /\$9\.00/);
  assert.match(html, /25%&nbsp;off/);
  assert.match(html, /background:#aa3300/);
  assert.match(html, /color:#ffee00/);
});

test("product cards respect limit and buy button label", () => {
  const html = compileEmailDocument(
    {
      version: 1,
      blocks: [
        {
          id: "p",
          type: "products",
          productIds: ["1", "2", "3"],
          columns: 2,
          limit: 2,
          buttonLabel: "Buy",
        },
      ],
    },
    {
      ...opts,
      productViews: [
        { id: "1", name: "A", priceLabel: "$1", imageUrl: null, href: "https://s.test/1" },
        { id: "2", name: "B", priceLabel: "$2", imageUrl: null, href: "https://s.test/2" },
        { id: "3", name: "C", priceLabel: "$3", imageUrl: null, href: "https://s.test/3" },
      ],
    },
  );
  assert.match(html, />A</);
  assert.match(html, />B</);
  assert.ok(!html.includes(">C<"));
  assert.match(html, />Buy</);
});

test("cart block renders abandoned order lines", () => {
  const html = compileEmailDocument(
    {
      version: 1,
      blocks: [
        {
          id: "c",
          type: "cart",
          imageSize: "sm",
          align: "center",
          showTotal: true,
          buttonLabel: "Finish checkout",
        },
      ],
    },
    {
      ...opts,
      shopHref: "https://shop.test",
      cartView: {
        totalLabel: "$11.00",
        checkoutHref: "https://shop.test",
        lines: [
          {
            name: "Dozen Eggs",
            quantity: 2,
            unitPriceLabel: "$5.50",
            lineTotalLabel: "$11.00",
            imageUrl: "https://i.test/eggs.jpg",
            optionsLabel: "Free range",
          },
        ],
      },
    },
  );
  assert.match(html, /Dozen Eggs/);
  assert.match(html, /Free range/);
  assert.match(html, /2&nbsp;×&nbsp;\$5\.50/);
  assert.match(html, /Total \$11\.00/);
  assert.match(html, /Finish checkout/);
  assert.match(html, /width="56"/);
  assert.match(html, /text-align:center/);
  assert.match(html, /align="center"/);
});

test("cart block shows placeholder without cartView", () => {
  const html = compileEmailDocument(
    { version: 1, blocks: [{ id: "c", type: "cart" }] },
    opts,
  );
  assert.match(html, /abandoned checkout appear here/i);
});

test("logo and image size compile with alignment", () => {
  const html = compileEmailDocument(
    {
      version: 1,
      blocks: [
        {
          id: "l",
          type: "logo",
          imageUrl: "https://i.test/logo.png",
          size: "sm",
          align: "center",
          href: "https://shop.test",
        },
        {
          id: "i",
          type: "image",
          imageUrl: "https://i.test/pic.jpg",
          size: "md",
          align: "right",
        },
        { id: "t", type: "text", html: "<p>Hello</p>", align: "center" },
      ],
    },
    opts,
  );
  assert.match(html, /display:block;width:96px;max-width:100%/);
  assert.match(html, /display:block;width:280px;max-width:100%/);
  assert.match(html, /margin:0 auto/);
  assert.match(html, /margin:0 0 0 auto/);
  assert.match(html, /align="center"/);
  assert.match(html, /align="right"/);
  assert.match(html, /text-align:center/);
  assert.match(html, /text-align:right/);
});

test("legacy fields convert and parse round-trips", () => {
  const doc = documentFromLegacyFields({ heading: "Hi", body: "Line", imageUrl: "https://i.test/a.jpg", ctaLabel: "Shop", ctaUrl: "https://s.test" });
  assert.deepEqual(doc.blocks.map((b) => b.type), ["hero", "text", "button"]);
  assert.deepEqual(parseEmailDocument(JSON.parse(JSON.stringify(doc))), doc);
  assert.equal(parseEmailDocument({ version: 2, blocks: [] }), null);
});
