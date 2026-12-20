import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { listStripeConnections, listSquareConnections } from "@/lib/admin-payment-connections";
import { isStripeBillingConfigured, listConfiguredCardPlanPrices, listConfiguredCashPlanPrices } from "@/lib/stripe";
import { listPromoCodes } from "@/lib/list-promo-codes";
import { loadAdminAffiliates } from "@/lib/affiliate/load-admin-affiliates";
import { platformAiUsage } from "@/lib/website-ai/assistant/usage/summary-platform";
import { loadEmailStats, loadTrackingStart, type EmailStatsRangeKey } from "@/lib/email-stats/load-email-stats";
import { runTool, type AdminMcpServer } from "@/lib/admin-mcp/tool-kit";

export function registerPlatformMoreTools(server: AdminMcpServer) {
  server.registerTool("list_payment_connections", {
    description: "Stripe and Square connection status for owners.",
    inputSchema: z.object({}),
  }, async () => runTool(async () => ({
    stripe: await listStripeConnections(),
    square: await listSquareConnections(),
  })));

  server.registerTool("billing_snapshot", {
    description: "Configured SaaS prices and promo codes.",
    inputSchema: z.object({}),
  }, async () => runTool(async () => ({
    configured: isStripeBillingConfigured(),
    cash: listConfiguredCashPlanPrices(),
    card: listConfiguredCardPlanPrices(),
    promos: isStripeBillingConfigured() ? await listPromoCodes() : [],
  })));

  server.registerTool("list_invites", {
    description: "Lifetime invites without invite tokens.",
    inputSchema: z.object({}),
  }, async () => runTool(() => prisma.lifetimeInvite.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true, note: true, maxUses: true, useCount: true, createdAt: true,
      redemptions: { take: 5, orderBy: { createdAt: "desc" }, select: { email: true, createdAt: true } },
    },
  })));

  server.registerTool("affiliates_overview", {
    description: "Affiliate clicks, commissions and payouts.",
    inputSchema: z.object({}),
  }, async () => runTool(async () => ({
    affiliates: await loadAdminAffiliates(),
    payouts: await prisma.affiliatePayout.findMany({ orderBy: { paidAt: "desc" }, take: 25 }),
  })));

  server.registerTool("ai_usage", {
    description: "Platform AI usage.",
    inputSchema: z.object({}),
  }, async () => runTool(() => platformAiUsage()));

  server.registerTool("email_stats", {
    description: "Lifecycle email stats by kind.",
    inputSchema: z.object({ range: z.enum(["7", "30", "90", "all"]).optional() }),
  }, async ({ range }) => runTool(async () => {
    const trackingStart = await loadTrackingStart();
    return loadEmailStats((range ?? "30") as EmailStatsRangeKey, trackingStart);
  }));

  server.registerTool("gallery_list", {
    description: "Gallery stands.",
    inputSchema: z.object({}),
  }, async () => runTool(() => prisma.galleryStand.findMany({
    orderBy: [{ status: "asc" }, { sortOrder: "asc" }],
    select: { id: true, displayName: true, location: true, caption: true, imageUrl: true, status: true, source: true, sortOrder: true },
  })));
}
