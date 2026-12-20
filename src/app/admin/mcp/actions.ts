"use server";

import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/session";
import { createAdminMcpToken, revokeAdminMcpToken } from "@/lib/admin-mcp/token-store";

export async function createAdminMcpTokenAction(formData: FormData) {
  const admin = await requireAdmin();
  const created = await createAdminMcpToken({
    name: String(formData.get("name") ?? "Cursor"),
    createdByUserId: admin.id,
  });
  redirect(`/admin/mcp?created=${encodeURIComponent(created.token)}`);
}

export async function revokeAdminMcpTokenAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (id) await revokeAdminMcpToken(id);
  redirect("/admin/mcp");
}
