import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { shouldServePublicStorefront } from "./storefront-public-access";

describe("shouldServePublicStorefront", () => {
  it("blocks unpublished public traffic", () => {
    assert.equal(
      shouldServePublicStorefront({ isPublished: false, ownerDraftPreview: false }),
      false,
    );
  });

  it("allows owner draft preview before publish", () => {
    assert.equal(
      shouldServePublicStorefront({ isPublished: false, ownerDraftPreview: true }),
      true,
    );
  });

  it("allows published sites", () => {
    assert.equal(
      shouldServePublicStorefront({ isPublished: true, ownerDraftPreview: false }),
      true,
    );
  });
});
