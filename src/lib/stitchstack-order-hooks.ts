/**
 * Fire-and-forget Vendl → Stitchstack order pushes after payment/status commits.
 * Only runs when Analytics is connected (storefront pixel present).
 */

import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { isStitchstackPartnerConfigured } from "@/lib/stitchstack";
import { readStitchstackPixel } from "@/lib/stitchstack-pixel-parse";
import { pushOrderToStitchstack } from "@/lib/stitchstack-orders-sync";

async function ownerHasAnalytics(ownerId: string): Promise<boolean> {
  if (!isStitchstackPartnerConfigured()) return false;
  const storefront = await prisma.storefront.findUnique({
    where: { ownerId },
    select: { stitchstackPixel: true },
  });
  if (!storefront?.stitchstackPixel) return false;
  return Boolean(readStitchstackPixel(storefront.stitchstackPixel));
}

export async function runStitchstackOrderPush(orderId: string): Promise<void> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { id: true, ownerId: true },
  });
  if (!order) return;
  if (!(await ownerHasAnalytics(order.ownerId))) return;
  await pushOrderToStitchstack(order.ownerId, order.id);
}

function schedule(label: string, work: () => Promise<void>) {
  const run = () =>
    work().catch((err) => {
      console.error(`[stitchstack] ${label} failed`, err);
    });
  try {
    after(run);
  } catch {
    void run();
  }
}

/** Schedule a slim order upsert to Stitchstack (status/total/channel changes). */
export function hookStitchstackOrderSync(orderId: string): void {
  schedule(`order-push:${orderId}`, () => runStitchstackOrderPush(orderId));
}
