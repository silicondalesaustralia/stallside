import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ADMIN_MCP_TOKEN_PREFIX,
  adminMcpTokensEqual,
  bearerToken,
  hashAdminMcpToken,
  mintAdminMcpToken,
} from "./token";

describe("admin MCP tokens", () => {
  it("mints a prefixed token and hashes it", () => {
    const token = mintAdminMcpToken();
    assert.equal(token.startsWith(ADMIN_MCP_TOKEN_PREFIX), true);
    assert.equal(hashAdminMcpToken(token).length, 64);
    assert.notEqual(hashAdminMcpToken(token), token);
  });

  it("compares tokens in constant time via hashes", () => {
    const token = mintAdminMcpToken();
    assert.equal(adminMcpTokensEqual(token, token), true);
    assert.equal(adminMcpTokensEqual(token, mintAdminMcpToken()), false);
  });

  it("reads a Bearer header and fails closed", () => {
    const token = mintAdminMcpToken();
    assert.equal(bearerToken(new Request("https://vendl.app/api/mcp")), null);
    assert.equal(
      bearerToken(new Request("https://vendl.app/api/mcp", { headers: { authorization: `Bearer ${token}` } })),
      token,
    );
    assert.equal(
      bearerToken(new Request("https://vendl.app/api/mcp", { headers: { authorization: "Basic abc" } })),
      null,
    );
  });
});
