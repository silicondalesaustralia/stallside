import type { McpServer } from "@modelcontextprotocol/server";
import { registerPlatformTools } from "@/lib/admin-mcp/tools/platform";
import { registerPlatformMoreTools } from "@/lib/admin-mcp/tools/platform-more";
import { registerOwnerTools } from "@/lib/admin-mcp/tools/owners";
import { registerBlogReadTools } from "@/lib/admin-mcp/tools/blogs";
import { registerPageReadTools } from "@/lib/admin-mcp/tools/pages";
import { registerInspectTools } from "@/lib/admin-mcp/tools/inspect";
import { registerWriteTools } from "@/lib/admin-mcp/tools/writes";

export function registerAdminMcpTools(server: McpServer) {
  registerPlatformTools(server);
  registerPlatformMoreTools(server);
  registerOwnerTools(server);
  registerBlogReadTools(server);
  registerPageReadTools(server);
  registerInspectTools(server);
  registerWriteTools(server);
}
