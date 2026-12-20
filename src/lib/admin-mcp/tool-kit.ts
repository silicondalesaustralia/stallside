import type { McpServer } from "@modelcontextprotocol/server";
import { errorToolResult, jsonToolResult } from "@/lib/admin-mcp/redact";

export async function runTool(work: () => Promise<unknown>) {
  try {
    return jsonToolResult(await work());
  } catch (error) {
    return errorToolResult(error instanceof Error ? error.message : "Tool failed");
  }
}

export type AdminMcpServer = McpServer;
