import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { isIndexableMarketingHost } from "./platform-indexing";

describe("isIndexableMarketingHost", () => {
  const prev = process.env.VENDL_BETA_APP;
  afterEach(() => {
    if (prev === undefined) delete process.env.VENDL_BETA_APP;
    else process.env.VENDL_BETA_APP = prev;
  });

  it("allows only the apex host", () => {
    delete process.env.VENDL_BETA_APP;
    assert.equal(isIndexableMarketingHost("vendl.app"), true);
    assert.equal(isIndexableMarketingHost("VENDL.APP."), true);
  });

  it("blocks www, seller hosts, staging, and beta", () => {
    delete process.env.VENDL_BETA_APP;
    assert.equal(isIndexableMarketingHost("www.vendl.app"), false);
    assert.equal(isIndexableMarketingHost("alexasegg.vendl.app"), false);
    assert.equal(isIndexableMarketingHost("beta.vendl.app"), false);
    assert.equal(isIndexableMarketingHost("staging.vendl.app"), false);
    assert.equal(isIndexableMarketingHost("example.com"), false);
    assert.equal(isIndexableMarketingHost(""), false);
    process.env.VENDL_BETA_APP = "1";
    assert.equal(isIndexableMarketingHost("vendl.app"), false);
  });
});
