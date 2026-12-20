import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { jsonToolResult, redactAdminPayload } from "./redact";

describe("admin MCP redaction", () => {
  it("strips secrets and keeps owner emails plus Stripe ids", () => {
    const redacted = redactAdminPayload({
      contactEmail: "owner@example.com",
      stripeCustomerId: "cus_123",
      stripeSubscriptionId: "sub_123",
      accessTokenEnc: "secret",
      refreshTokenEnc: "secret",
      tokenHash: "abc",
      token: "invite-or-session",
      manageToken: "manage",
      opsLookupToken: "ops",
      stripePaymentMethodId: "pm_123",
      passwordHash: "hash",
      nested: { inviteToken: "inv", name: "Stall" },
    });
    assert.deepEqual(redacted, {
      contactEmail: "owner@example.com",
      stripeCustomerId: "cus_123",
      stripeSubscriptionId: "sub_123",
      nested: { name: "Stall" },
    });
  });

  it("serialises dates and never leaks blocked keys in tool JSON", () => {
    const result = jsonToolResult({ createdAt: new Date("2026-01-02T00:00:00.000Z"), tokenHash: "nope" });
    assert.match(result.content[0].text, /2026-01-02T00:00:00.000Z/);
    assert.equal(result.content[0].text.includes("tokenHash"), false);
  });
});
