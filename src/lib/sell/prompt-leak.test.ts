import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getMarket, getPublishedMarkets } from "./markets";
import { sellDocumentTitle, sellSocialTitle } from "./page-title";
import { sellCopyHasPromptLeak } from "./prompt-leak";
import { GUIDE_TO_SELL_SLUG, HOME_SELL_NICHES, SELL_TO_GUIDE_SLUGS } from "./sell-guide-map";

function marketCopy(market: ReturnType<typeof getPublishedMarkets>[number]): string[] {
  return [
    market.seo.title,
    market.seo.description,
    market.hero.heading,
    market.hero.body,
    market.storefront.heading,
    market.storefront.body,
    ...market.faqs.flatMap((faq) => [faq.question, faq.answer]),
    ...market.calculator.assumptions,
    market.marketing.socialExample,
    market.marketing.videoExample,
    market.marketing.emailExample,
  ];
}

describe("sell prompt-leak lint", () => {
  it("keeps leaked prompt instructions out of published /sell copy", () => {
    for (const market of getPublishedMarkets()) {
      for (const text of marketCopy(market)) {
        assert.equal(
          sellCopyHasPromptLeak(text),
          false,
          `${market.slug}: ${text}`,
        );
      }
    }
  });
});

describe("sell titles", () => {
  it("leaves a single brand slot for the root title template", () => {
    for (const market of getPublishedMarkets()) {
      const title = sellDocumentTitle(market.seo.title);
      assert.equal(/vendl/i.test(title), false, market.slug);
      assert.equal(sellSocialTitle(title), `${title} · Vendl`);
    }
  });
});

describe("sell internal link maps", () => {
  it("only maps published /sell slugs", () => {
    for (const slug of HOME_SELL_NICHES) {
      assert.ok(getMarket(slug), slug);
    }
    for (const slug of Object.keys(SELL_TO_GUIDE_SLUGS)) {
      assert.ok(getMarket(slug), slug);
    }
    for (const slug of Object.values(GUIDE_TO_SELL_SLUG)) {
      if (!slug) continue;
      assert.ok(getMarket(slug), slug);
    }
  });
});
