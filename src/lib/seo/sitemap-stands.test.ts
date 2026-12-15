import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CartMode } from "@/generated/prisma/client";
import {
  isExcludedFromPlatformSitemap,
  standBelongsInPlatformSitemap,
  type SitemapStandRow,
} from "./sitemap-stands";

function row(
  overrides: Partial<SitemapStandRow> & { slug: string },
): SitemapStandRow {
  return {
    id: overrides.id ?? "stand-1",
    slug: overrides.slug,
    cartMode: overrides.cartMode ?? CartMode.PRODUCT,
    owner: overrides.owner ?? {
      storefront: null,
      stands: [{ id: overrides.id ?? "stand-1" }],
    },
  };
}

describe("isExcludedFromPlatformSitemap", () => {
  it("drops known test and demo-shaped slugs", () => {
    assert.equal(isExcludedFromPlatformSitemap("test-customer-choice"), true);
    assert.equal(isExcludedFromPlatformSitemap("alexa-s-egg-stand-3"), true);
    assert.equal(isExcludedFromPlatformSitemap("test-anything"), true);
    assert.equal(isExcludedFromPlatformSitemap("real-farm-shop"), false);
  });
});

describe("standBelongsInPlatformSitemap", () => {
  it("keeps plain active stands without a published site", () => {
    assert.equal(standBelongsInPlatformSitemap(row({ slug: "green-valley" })), true);
  });

  it("drops customer-choice stands that redirect to /pay", () => {
    assert.equal(
      standBelongsInPlatformSitemap(
        row({ slug: "open-till", cartMode: CartMode.CUSTOMER_CHOICE }),
      ),
      false,
    );
  });

  it("drops stands with an active custom domain", () => {
    assert.equal(
      standBelongsInPlatformSitemap(
        row({
          slug: "fletcherbrook",
          owner: {
            storefront: {
              isPublished: true,
              draftConfig: {},
              domains: [{ id: "dom-1" }],
            },
            stands: [{ id: "stand-1" }],
          },
        }),
      ),
      false,
    );
  });

  it("drops the published website stand (legacy /s/ redirects away)", () => {
    assert.equal(
      standBelongsInPlatformSitemap(
        row({
          id: "stand-1",
          slug: "bakery",
          owner: {
            storefront: {
              isPublished: true,
              draftConfig: {},
              domains: [],
            },
            stands: [{ id: "stand-1" }],
          },
        }),
      ),
      false,
    );
  });

  it("keeps a secondary stand when another stand powers the website", () => {
    assert.equal(
      standBelongsInPlatformSitemap(
        row({
          id: "stand-2",
          slug: "pop-up",
          owner: {
            storefront: {
              isPublished: true,
              draftConfig: { websiteStandId: "stand-1" },
              domains: [],
            },
            stands: [{ id: "stand-1" }, { id: "stand-2" }],
          },
        }),
      ),
      true,
    );
  });
});
