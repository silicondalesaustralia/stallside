import type { Prisma } from "@/generated/prisma/client";
import { writeDraftOrRedirect } from "@/lib/website/persistence/draft-redirect";
import {
  healStorefrontRedirects,
  mergeStorefrontRedirectsIntoRaw,
  normalizeRedirectFromPath,
  type StorefrontRedirect,
} from "@/lib/studio/redirects";

export const REDIRECTS_PATH = "/dashboard/website/redirects";

export function sameFromPath(a: string, b: string) {
  const na = normalizeRedirectFromPath(a) ?? a.toLowerCase();
  const nb = normalizeRedirectFromPath(b) ?? b.toLowerCase();
  return na === nb;
}

export function upsertLiveRedirect(
  live: StorefrontRedirect[],
  one: StorefrontRedirect,
): StorefrontRedirect[] {
  const healed = healStorefrontRedirects([one])[0] ?? one;
  return [
    ...live.filter((r) => r.id !== healed.id && !sameFromPath(r.fromPath, healed.fromPath)),
    healed,
  ];
}

/** Updates a live row in place when that From path (or id) is already published. */
export function patchLiveRedirectIfPresent(
  live: StorefrontRedirect[],
  one: StorefrontRedirect,
): StorefrontRedirect[] | null {
  const healed = healStorefrontRedirects([one])[0] ?? one;
  const idx = live.findIndex(
    (r) => r.id === healed.id || sameFromPath(r.fromPath, healed.fromPath),
  );
  if (idx < 0) return null;
  const next = [...live];
  next[idx] = healed;
  return next;
}

export function removeLiveRedirect(
  live: StorefrontRedirect[],
  removed: StorefrontRedirect | undefined,
): StorefrontRedirect[] {
  if (!removed) return live;
  return live.filter(
    (r) => r.id !== removed.id && !sameFromPath(r.fromPath, removed.fromPath),
  );
}

export async function healDraftRedirectsIfNeeded(
  ownerId: string,
  storefront: { draftConfig: unknown; draftRevision: number },
  redirects: StorefrontRedirect[],
  raw: StorefrontRedirect[],
) {
  const needsHeal = redirects.some((r, i) => r.fromPath !== raw[i]?.fromPath);
  if (!needsHeal) return;
  await writeDraftOrRedirect({
    ownerId,
    expectedRevision: storefront.draftRevision,
    draftConfig: mergeStorefrontRedirectsIntoRaw(
      storefront.draftConfig,
      redirects,
    ) as Prisma.InputJsonValue,
    conflictPath: REDIRECTS_PATH,
  });
}
