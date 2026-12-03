"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/session";
import { parseEmailDocument } from "@/lib/communication/email-document";
import {
  ensureAbandonedCartSequence,
  saveAbandonedCartSequence,
} from "@/lib/communication/abandoned-cart-sequence";
import { shopFullUrl } from "@/lib/storefront/paths";
import { prisma } from "@/lib/prisma";

async function shopUrlFor(ownerId: string): Promise<string> {
  const stand = await prisma.stand.findFirst({
    where: { ownerId, isActive: true },
    orderBy: { createdAt: "asc" },
    select: { slug: true },
  });
  return stand ? shopFullUrl(stand.slug) : "";
}

export async function openAbandonedCartSequence() {
  const { owner } = await requireOwner();
  await ensureAbandonedCartSequence(owner.id, await shopUrlFor(owner.id));
  redirect("/dashboard/communication/abandoned-cart");
}

export async function saveAbandonedCartForm(formData: FormData) {
  const { owner } = await requireOwner();
  const sequenceId = String(formData.get("sequenceId") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const enabled = formData.get("enabled") === "on";
  const count = Number.parseInt(String(formData.get("stepCount") ?? "0"), 10);
  if (!sequenceId || !Number.isFinite(count) || count < 1) {
    return { error: "Invalid sequence." };
  }

  const steps = [];
  for (let i = 0; i < Math.min(count, 8); i += 1) {
    const subject = String(formData.get(`step_${i}_subject`) ?? "").trim();
    const hoursRaw = String(formData.get(`step_${i}_delayHours`) ?? "2").trim();
    const hours = Number.parseFloat(hoursRaw);
    const delayMinutes = Math.round((Number.isFinite(hours) ? hours : 2) * 60);
    const previewText = String(formData.get(`step_${i}_previewText`) ?? "").trim();
    const rawJson = String(formData.get(`step_${i}_documentJson`) ?? "").trim();
    let document = null;
    if (rawJson) {
      try {
        document = parseEmailDocument(JSON.parse(rawJson));
      } catch {
        return { error: `Email ${i + 1} layout is invalid.` };
      }
    }
    if (!document) return { error: `Email ${i + 1} needs a layout.` };
    steps.push({ delayMinutes, subject, previewText, document, body: "" });
  }

  const result = await saveAbandonedCartSequence({
    ownerId: owner.id,
    sequenceId,
    name,
    enabled,
    steps,
  });
  if ("error" in result) return { error: result.error };

  revalidatePath("/dashboard/communication");
  revalidatePath("/dashboard/communication/abandoned-cart");
  redirect("/dashboard/communication?kind=abandoned-cart");
}
