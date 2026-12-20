import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseHomeCopy, DEFAULT_HOME_COPY } from "./copy";
import { isCustomMarketingPath, isReservedMarketingPath, withLockedRobotsDisallow } from "./reserved";

describe("marketing CMS fallbacks and writes", () => {
  it("falls back to coded home copy when CMS fields are empty", () => {
    const copy = parseHomeCopy({});
    assert.equal(copy.heroTitle, DEFAULT_HOME_COPY.heroTitle);
    assert.equal(copy.heroCta, DEFAULT_HOME_COPY.heroCta);
    assert.equal(copy.faqs.length, DEFAULT_HOME_COPY.faqs.length);
  });

  it("uses CMS overrides when present", () => {
    const copy = parseHomeCopy({ heroTitle: "Grow it.", heroCta: "Join free" });
    assert.equal(copy.heroTitle, "Grow it.");
    assert.equal(copy.heroCta, "Join free");
    assert.equal(copy.heroAccent, DEFAULT_HOME_COPY.heroAccent);
  });

  it("rejects reserved custom page paths", () => {
    assert.equal(isReservedMarketingPath("/admin"), true);
    assert.equal(isReservedMarketingPath("/dashboard"), true);
    assert.equal(isReservedMarketingPath("/sell"), true);
    assert.equal(isCustomMarketingPath("/admin"), false);
    assert.equal(isCustomMarketingPath("/sell"), false);
    assert.equal(isCustomMarketingPath("/makers"), true);
  });

  it("keeps locked robots disallows even if CMS omits them", () => {
    const paths = withLockedRobotsDisallow(["/checkout"]);
    assert.equal(paths.includes("/admin"), true);
    assert.equal(paths.includes("/dashboard"), true);
    assert.equal(paths.includes("/api"), true);
    assert.equal(paths.includes("/login"), true);
    assert.equal(paths.includes("/checkout"), true);
  });
});
