import { prisma } from "@/lib/prisma";
import { timingSafeEqual } from "node:crypto";
import {
  ADMIN_MCP_TOKEN_PREFIX,
  hashAdminMcpToken,
  mintAdminMcpToken,
} from "@/lib/admin-mcp/token";

export async function createAdminMcpToken(input: {
  name: string;
  createdByUserId: string;
}): Promise<{ id: string; token: string; name: string }> {
  const name = input.name.trim().slice(0, 80) || "Cursor";
  const token = mintAdminMcpToken();
  const row = await prisma.adminMcpToken.create({
    data: {
      name,
      tokenHash: hashAdminMcpToken(token),
      createdByUserId: input.createdByUserId,
    },
    select: { id: true, name: true },
  });
  return { id: row.id, token, name: row.name };
}

export async function revokeAdminMcpToken(id: string): Promise<void> {
  await prisma.adminMcpToken.updateMany({
    where: { id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function listAdminMcpTokens() {
  return prisma.adminMcpToken.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      createdAt: true,
      lastUsedAt: true,
      revokedAt: true,
    },
  });
}

export async function findActiveAdminMcpToken(raw: string) {
  if (!raw.startsWith(ADMIN_MCP_TOKEN_PREFIX)) return null;
  const tokenHash = hashAdminMcpToken(raw);
  const row = await prisma.adminMcpToken.findUnique({
    where: { tokenHash },
    select: { id: true, revokedAt: true, tokenHash: true },
  });
  if (!row || row.revokedAt) return null;
  const stored = Buffer.from(row.tokenHash, "hex");
  const presented = Buffer.from(tokenHash, "hex");
  if (stored.length !== presented.length || !timingSafeEqual(stored, presented)) return null;
  await prisma.adminMcpToken.update({
    where: { id: row.id },
    data: { lastUsedAt: new Date() },
  });
  return { id: row.id };
}
