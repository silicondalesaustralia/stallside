import crypto from "node:crypto";

export const ADMIN_MCP_TOKEN_PREFIX = "vam_";

export function hashAdminMcpToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function mintAdminMcpToken(): string {
  return `${ADMIN_MCP_TOKEN_PREFIX}${crypto.randomBytes(32).toString("base64url")}`;
}

export function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match?.[1] ?? null;
}

export function adminMcpTokensEqual(left: string, right: string): boolean {
  const a = Buffer.from(hashAdminMcpToken(left), "hex");
  const b = Buffer.from(hashAdminMcpToken(right), "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
