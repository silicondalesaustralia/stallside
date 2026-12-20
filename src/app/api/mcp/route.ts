import type { AuthInfo } from "@modelcontextprotocol/server";
import { createMcpHandler, withMcpAuth } from "mcp-handler";
import { findActiveAdminMcpToken } from "@/lib/admin-mcp/token-store";
import { registerAdminMcpTools } from "@/lib/admin-mcp/register";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const handler = createMcpHandler(
  (server) => {
    registerAdminMcpTools(server);
  },
  { serverInfo: { name: "vendl-admin", version: "1.0.0" } },
);

const verifyToken = async (
  _req: Request,
  bearerToken?: string,
): Promise<AuthInfo | undefined> => {
  if (!bearerToken) return undefined;
  const row = await findActiveAdminMcpToken(bearerToken);
  if (!row) return undefined;
  return { token: bearerToken, scopes: ["admin"], clientId: row.id };
};

const authHandler = withMcpAuth(handler, verifyToken, { required: true });

export { authHandler as GET, authHandler as POST, authHandler as DELETE };
