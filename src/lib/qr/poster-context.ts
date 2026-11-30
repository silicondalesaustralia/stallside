import { prisma } from "@/lib/prisma";
import { formatMoney } from "@/lib/public-product";
import { businessPageProductWhere } from "@/lib/product-visibility";
import { ensureCustomPages } from "@/lib/studio/custom-pages";
import { loadFirstOrderLine, loadPosterExtras, type PosterExtras } from "./poster-extras";
import { defaultsForKind, productBundleLines } from "./poster-kind";
import type { QrTarget, QrTargetKind } from "./target-types";

export type PosterContext = PosterExtras & {
  kind: QrTargetKind;
  destinationTitle: string | null;
  priceLine: string | null;
  defaultSignMessage: string;
  defaultCta: string;
  canShowBundles: boolean;
  canShowFreshness: boolean;
};

export { defaultsForKind, productBundleLines, resolvePosterForTarget } from "./poster-kind";

function emptyExtras(): PosterExtras {
  return { bundleLines: [], firstOrderLine: null, freshnessLines: [] };
}

/** Live destination fields + kind-scoped extras for the print poster. */
export async function loadPosterContext(standId: string, target: QrTarget): Promise<PosterContext> {
  const defaults = defaultsForKind(target.kind);
  const base: PosterContext = {
    kind: target.kind,
    destinationTitle: null,
    priceLine: null,
    ...emptyExtras(),
    ...defaults,
  };

  if (target.kind === "home" || target.kind === "shop") {
    const extras = await loadPosterExtras(standId);
    return { ...base, ...extras, destinationTitle: target.kind === "shop" ? "Shop" : null };
  }

  if (target.kind === "cart") {
    return { ...base, destinationTitle: "Cart", firstOrderLine: await loadFirstOrderLine(standId) };
  }

  const id = target.id ?? "";
  if (!id) return base;

  if (target.kind === "product") return loadProductContext(standId, id, base);
  if (target.kind === "category") return loadCategoryContext(standId, id, base);
  if (target.kind === "menu" || target.kind === "preorder_page") {
    return loadNamedStandTarget(standId, target.kind, id, base);
  }
  if (target.kind === "page") return loadPageContext(standId, id, base);
  return base;
}

async function loadProductContext(
  standId: string,
  productId: string,
  base: PosterContext,
): Promise<PosterContext> {
  const [stand, product] = await Promise.all([
    prisma.stand.findUnique({
      where: { id: standId },
      select: {
        currency: true,
        firstOrderDiscountEnabled: true,
        firstOrderDiscountAmountCents: true,
        firstOrderDiscountPercent: true,
      },
    }),
    prisma.product.findFirst({
      where: { AND: [{ id: productId, standId, isActive: true }, businessPageProductWhere] },
      select: { name: true, priceCents: true, priceTiers: true, freshnessNote: true },
    }),
  ]);
  if (!stand || !product) return base;

  const freshness = product.freshnessNote?.trim();
  let firstOrderLine: string | null = null;
  if (stand.firstOrderDiscountEnabled) {
    const amount = stand.firstOrderDiscountAmountCents;
    firstOrderLine =
      amount != null && amount > 0
        ? `First time? Get ${formatMoney(amount, stand.currency)} off - enter your email at checkout.`
        : `First time? Get ${stand.firstOrderDiscountPercent}% off - enter your email at checkout.`;
  }

  return {
    ...base,
    destinationTitle: product.name,
    priceLine: formatMoney(product.priceCents, stand.currency),
    bundleLines: productBundleLines(product.name, product.priceTiers, stand.currency),
    freshnessLines: freshness ? [freshness] : [],
    firstOrderLine,
  };
}

async function loadCategoryContext(
  standId: string,
  categoryId: string,
  base: PosterContext,
): Promise<PosterContext> {
  const stand = await prisma.stand.findUnique({ where: { id: standId }, select: { ownerId: true } });
  if (!stand) return base;
  const row = await prisma.category.findFirst({
    where: { id: categoryId, ownerId: stand.ownerId, isActive: true },
    select: { title: true },
  });
  return {
    ...base,
    destinationTitle: row?.title ?? null,
    firstOrderLine: await loadFirstOrderLine(standId),
  };
}

async function loadNamedStandTarget(
  standId: string,
  kind: "menu" | "preorder_page",
  id: string,
  base: PosterContext,
): Promise<PosterContext> {
  const row =
    kind === "menu"
      ? await prisma.menu.findFirst({ where: { id, standId, isActive: true }, select: { title: true } })
      : await prisma.preOrderPage.findFirst({
          where: { id, standId, isActive: true },
          select: { title: true },
        });
  return {
    ...base,
    destinationTitle: row?.title ?? null,
    firstOrderLine: await loadFirstOrderLine(standId),
  };
}

async function loadPageContext(
  standId: string,
  pageId: string,
  base: PosterContext,
): Promise<PosterContext> {
  const stand = await prisma.stand.findUnique({ where: { id: standId }, select: { ownerId: true } });
  if (!stand) return base;
  const storefront = await prisma.storefront.findUnique({
    where: { ownerId: stand.ownerId },
    select: { draftConfig: true },
  });
  const page = ensureCustomPages(storefront?.draftConfig ?? {}).find((p) => p.id === pageId && p.enabled);
  return {
    ...base,
    destinationTitle: page?.title ?? null,
    firstOrderLine: await loadFirstOrderLine(standId),
  };
}
