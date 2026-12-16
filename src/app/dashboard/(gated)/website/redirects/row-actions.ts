"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ownerIdHasProAccess } from "@/lib/owner-pro-access";
import { requireWebsiteOwner } from "@/lib/website/require-website-owner";
import { patchLiveConfig } from "@/lib/website/persistence/live-patch";
import {
  ensureStorefront,
  storefrontPublicPath,
} from "@/lib/catalogue/storefront";
import {
  extractStorefrontRedirects,
  mergeStorefrontRedirectsIntoRaw,
} from "@/lib/studio/redirects";
import type { Prisma } from "@/generated/prisma/client";
import { writeDraftOrRedirect } from "@/lib/website/persistence/draft-redirect";
import {
  patchLiveRedirectIfPresent,
  REDIRECTS_PATH,
  removeLiveRedirect,
} from "./publish-helpers";

async function requireRedirectsOwner() {
  const session = await requireWebsiteOwner();
  if (!(await ownerIdHasProAccess(session.owner.id))) redirect(REDIRECTS_PATH);
  return session;
}

export async function deleteStorefrontRedirect(formData: FormData) {
  const { owner } = await requireRedirectsOwner();
  const id = String(formData.get("id") ?? "");
  const storefront = await ensureStorefront(owner.id, owner.businessName);
  const existing = extractStorefrontRedirects(storefront.draftConfig);
  const removed = existing.find((r) => r.id === id);
  const next = existing.filter((r) => r.id !== id);
  const merged = mergeStorefrontRedirectsIntoRaw(storefront.draftConfig, next);
  await writeDraftOrRedirect({
    ownerId: owner.id,
    expectedRevision: storefront.draftRevision,
    draftConfig: merged as Prisma.InputJsonValue,
    conflictPath: REDIRECTS_PATH,
  });
  const liveBefore = extractStorefrontRedirects(storefront.publishedConfig);
  if (removed && removeLiveRedirect(liveBefore, removed).length !== liveBefore.length) {
    await patchLiveConfig(owner.id, (publishedConfig) => {
      const live = extractStorefrontRedirects(publishedConfig);
      return mergeStorefrontRedirectsIntoRaw(
        publishedConfig,
        removeLiveRedirect(live, removed),
      ) as Prisma.InputJsonValue;
    });
  }

  revalidatePath("/dashboard/website/redirects");
  revalidatePath(storefrontPublicPath(storefront.slug));
  redirect("/dashboard/website/redirects?deleted=1");
}

export async function toggleStorefrontRedirect(formData: FormData) {
  const { owner } = await requireRedirectsOwner();
  const id = String(formData.get("id") ?? "");
  const storefront = await ensureStorefront(owner.id, owner.businessName);
  const existing = extractStorefrontRedirects(storefront.draftConfig);
  const next = existing.map((r) =>
    r.id === id ? { ...r, enabled: !r.enabled } : r,
  );
  const toggled = next.find((r) => r.id === id);
  const merged = mergeStorefrontRedirectsIntoRaw(storefront.draftConfig, next);
  await writeDraftOrRedirect({
    ownerId: owner.id,
    expectedRevision: storefront.draftRevision,
    draftConfig: merged as Prisma.InputJsonValue,
    conflictPath: REDIRECTS_PATH,
  });
  const liveBefore = extractStorefrontRedirects(storefront.publishedConfig);
  if (toggled && patchLiveRedirectIfPresent(liveBefore, toggled)) {
    await patchLiveConfig(owner.id, (publishedConfig) => {
      const live = extractStorefrontRedirects(publishedConfig);
      const patched = patchLiveRedirectIfPresent(live, toggled) ?? live;
      return mergeStorefrontRedirectsIntoRaw(
        publishedConfig,
        patched,
      ) as Prisma.InputJsonValue;
    });
  }

  revalidatePath("/dashboard/website/redirects");
  revalidatePath(storefrontPublicPath(storefront.slug));
  redirect("/dashboard/website/redirects?saved=1");
}
