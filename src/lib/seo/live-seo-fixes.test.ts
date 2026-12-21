import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sanitizeBlogHtml } from "@/lib/blog/sanitize-blog-html";
import { getPublishedMarkets } from "@/lib/sell";
import { seoTitle, titleCaseProductName } from "@/lib/sell/build-market-copy";
import { brandedTitle } from "@/lib/seo/branded-title";
import { isCrawlableStagingHost, isNoindexStagingHost } from "@/lib/seo/staging-noindex";
import { loadAllAuJurisdictionRecords } from "@/lib/jurisdictions/load";
import { formatFee } from "@/lib/jurisdictions/paths";
import { sourceLabel } from "@/lib/jurisdictions/source-label";
import { getAllFeatures } from "@/lib/features";

const LEAK =
  /\b(do not|don't|never|avoid|must not)\s+(invent|promise|claim|mention|publish|state|say)\b/i;
const DRAFT = /Do not publish|Complete the |\b(?:law|scope|gate|meta|contact|training|labelling|premises|money)\.[a-z_]+/;

describe("live SEO fixes", () => {
  it("keeps writer instructions out of published sell FAQs", () => {
    for (const market of getPublishedMarkets()) {
      for (const faq of market.faqs) {
        const text = `${faq.question} ${faq.answer}`;
        assert.equal(LEAK.test(text), false, `${market.slug}: ${faq.answer}`);
        assert.equal(/\b(TODO|TBD)\b|\{\{|\[unverified\]/.test(text), false, market.slug);
      }
    }
  });

  it("title-cases product names and does not double the brand", () => {
    assert.equal(titleCaseProductName("Spice blends"), "Spice Blends");
    assert.equal(titleCaseProductName("Candy and confectionery"), "Candy and Confectionery");
    assert.equal(titleCaseProductName("Printed T-shirts"), "Printed T-shirts");
    assert.equal(
      seoTitle({ slug: "spice-blends", label: "Spice blends" }),
      "Sell Spice Blends Online — Tools for Makers | Vendl",
    );
    assert.deepEqual(brandedTitle("Payments & fees · Vendl"), {
      absolute: "Payments & fees · Vendl",
    });
    assert.equal(brandedTitle("Product Features"), "Product Features");
  });

  it("keeps drafting notes and field keys off food-law fee and source text", () => {
    for (const record of loadAllAuJurisdictionRecords()) {
      assert.equal(DRAFT.test(formatFee(record)), false, record.slug);
      for (const source of record.sources) {
        const label = sourceLabel(record, source);
        assert.equal(DRAFT.test(label), false, `${record.slug} ${source.field}`);
        assert.equal(label === source.field, false, label);
        assert.equal(/\b(?:law|scope|gate|meta|contact|training|labelling|premises|money)\.[a-z_]+/.test(label), false, label);
      }
    }
  });

  it("encodes signup query strings once", () => {
    const once = sanitizeBlogHtml(
      '<p><a href="/signup?utm_source=blog&amp;utm_medium=article&amp;utm_campaign=cupcakes">Start</a></p>',
    );
    assert.match(once, /href="\/signup\?utm_source=blog&amp;utm_medium=article&amp;utm_campaign=cupcakes"/);
    assert.equal(once.includes("amp;amp;"), false);
    const again = sanitizeBlogHtml(once);
    assert.equal(again, once);
    const deep = sanitizeBlogHtml(
      '<p><a href="/signup?utm_source=blog&amp;amp;amp;utm_medium=article">Start</a></p>',
    );
    assert.equal(deep.includes("amp;amp;"), false);
  });

  it("noindexes staging hosts and keeps the staging apex crawlable", () => {
    assert.equal(isNoindexStagingHost("stagingv2.vendl.app"), true);
    assert.equal(isNoindexStagingHost("jack.stagingv2.vendl.app"), true);
    assert.equal(isNoindexStagingHost("staging.vendl.app"), true);
    assert.equal(isNoindexStagingHost("vendl.app"), false);
    assert.equal(isCrawlableStagingHost("stagingv2.vendl.app"), true);
    assert.equal(isCrawlableStagingHost("jack.stagingv2.vendl.app"), false);
  });

  it("lists the features hub and every feature page", () => {
    assert.equal(getAllFeatures().length + 1, 17);
  });
});
