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
  healStorefrontRedirects,
  mergeStorefrontRedirectsIntoRaw,
  sanitizeRedirectInput,
} from "@/lib/studio/redirects";
import type { Prisma } from "@/generated/prisma/client";
import { writeDraftOrRedirect } from "@/lib/website/persistence/draft-redirect";
import {
  healDraftRedirectsIfNeeded,
  REDIRECTS_PATH,
  sameFromPath,
  upsertLiveRedirect,
} from "./publish-helpers";

/** Website owner gate plus Pro; non-Pro owners land back on the page's upgrade card. */
async function requireRedirectsOwner() {
  const session = await requireWebsiteOwner();
  if (!(await ownerIdHasProAccess(session.owner.id))) redirect(REDIRECTS_PATH);
  return session;
}

export async function addStorefrontRedirect(formData: FormData) {
  const { owner } = await requireRedirectsOwner();
  const storefront = await ensureStorefront(owner.id, owner.businessName);
  const existing = healStorefrontRedirects(extractStorefrontRedirects(storefront.draftConfig));
  const next = sanitizeRedirectInput({
    fromPath: String(formData.get("fromPath") ?? ""),
    toPath: String(formData.get("toPath") ?? ""),
    code: String(formData.get("code") ?? "301"),
    enabled: true,
  });
  if (!next) redirect("/dashboard/website/redirects?error=invalid");
  if (existing.some((r) => sameFromPath(r.fromPath, next.fromPath))) {
    redirect("/dashboard/website/redirects?error=duplicate");
  }

  const merged = mergeStorefrontRedirectsIntoRaw(storefront.draftConfig, [
    ...existing,
    next,
  ]);
  await writeDraftOrRedirect({
    ownerId: owner.id,
    expectedRevision: storefront.draftRevision,
    draftConfig: merged as Prisma.InputJsonValue,
    conflictPath: REDIRECTS_PATH,
  });

  revalidatePath("/dashboard/website/redirects");
  revalidatePath(storefrontPublicPath(storefront.slug));
  redirect("/dashboard/website/redirects?saved=1");
}

export async function deleteStorefrontRedirect(formData: FormData) {
  const { owner } = await requireRedirectsOwner();
  const id = String(formData.get("id") ?? "");
  const storefront = await ensureStorefront(owner.id, owner.businessName);
  const existing = extractStorefrontRedirects(storefront.draftConfig);
  const next = existing.filter((r) => r.id !== id);
  const merged = mergeStorefrontRedirectsIntoRaw(storefront.draftConfig, next);
  await writeDraftOrRedirect({
    ownerId: owner.id,
    expectedRevision: storefront.draftRevision,
    draftConfig: merged as Prisma.InputJsonValue,
    conflictPath: REDIRECTS_PATH,
  });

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
  const merged = mergeStorefrontRedirectsIntoRaw(storefront.draftConfig, next);
  await writeDraftOrRedirect({
    ownerId: owner.id,
    expectedRevision: storefront.draftRevision,
    draftConfig: merged as Prisma.InputJsonValue,
    conflictPath: REDIRECTS_PATH,
  });

  revalidatePath("/dashboard/website/redirects");
  revalidatePath(storefrontPublicPath(storefront.slug));
  redirect("/dashboard/website/redirects?saved=1");
}

/** Makes only the redirect list live; other draft changes wait for "Publish website". */
export async function publishStorefrontRedirects() {
  const { owner } = await requireRedirectsOwner();
  const storefront = await ensureStorefront(owner.id, owner.businessName);
  const raw = extractStorefrontRedirects(storefront.draftConfig);
  const redirects = healStorefrontRedirects(raw);
  await healDraftRedirectsIfNeeded(owner.id, storefront, redirects, raw);
  const applied = await patchLiveConfig(
    owner.id,
    (publishedConfig) =>
      mergeStorefrontRedirectsIntoRaw(publishedConfig, redirects) as Prisma.InputJsonValue,
  );
  if (!applied) redirect(`${REDIRECTS_PATH}?error=not_published`);

  revalidatePath(REDIRECTS_PATH);
  revalidatePath(storefrontPublicPath(storefront.slug));
  redirect(`${REDIRECTS_PATH}?published=1`);
}

/** Publishes a single draft redirect onto the live site. */
export async function publishOneStorefrontRedirect(formData: FormData) {
  const { owner } = await requireRedirectsOwner();
  const id = String(formData.get("id") ?? "");
  const storefront = await ensureStorefront(owner.id, owner.businessName);
  const raw = extractStorefrontRedirects(storefront.draftConfig);
  const draftList = healStorefrontRedirects(raw);
  const one = draftList.find((r) => r.id === id);
  if (!one) redirect(`${REDIRECTS_PATH}?error=invalid`);

  await healDraftRedirectsIfNeeded(owner.id, storefront, draftList, raw);

  const applied = await patchLiveConfig(owner.id, (publishedConfig) => {
    const live = extractStorefrontRedirects(publishedConfig);
    return mergeStorefrontRedirectsIntoRaw(
      publishedConfig,
      upsertLiveRedirect(live, one),
    ) as Prisma.InputJsonValue;
  });
  if (!applied) redirect(`${REDIRECTS_PATH}?error=not_published`);

  revalidatePath(REDIRECTS_PATH);
  revalidatePath(storefrontPublicPath(storefront.slug));
  redirect(`${REDIRECTS_PATH}?published=1`);
}
