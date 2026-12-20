import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { audRatesFromMarket } from "@/lib/fx-to-aud";
import { platformFeesByOwner } from "@/lib/owner-ltv";
import { salesByOwner } from "@/lib/admin-sales";
import { loadOwnerPaymentLedger } from "@/lib/owner-payment-ledger";
import { ownerAiUsage } from "@/lib/website-ai/assistant/usage/summary-owner";
import { runTool, type AdminMcpServer } from "@/lib/admin-mcp/tool-kit";

export function registerOwnerTools(server: AdminMcpServer) {
  server.registerTool("list_owners", {
    description: "Search platform subscribers.",
    inputSchema: z.object({ q: z.string().optional(), page: z.number().int().min(1).optional() }),
  }, async ({ q, page }) => runTool(async () => {
    const take = 50;
    const skip = ((page ?? 1) - 1) * take;
    const query = (q ?? "").trim();
    const where: Prisma.OwnerWhereInput = query
      ? {
          OR: [
            { businessName: { contains: query, mode: "insensitive" } },
            { contactEmail: { contains: query, mode: "insensitive" } },
            { user: { email: { contains: query, mode: "insensitive" } } },
            { id: { contains: query, mode: "insensitive" } },
            { stands: { some: { name: { contains: query, mode: "insensitive" } } } },
            { stands: { some: { slug: { contains: query, mode: "insensitive" } } } },
          ],
        }
      : {};
    const [owners, total, fx] = await Promise.all([
      prisma.owner.findMany({
        where, skip, take, orderBy: { createdAt: "desc" },
        select: {
          id: true, businessName: true, contactEmail: true, subscriptionPlan: true, subscriptionStatus: true,
          lifetimeAccess: true, deletedAt: true, createdAt: true,
          user: { select: { email: true, role: true } },
          stands: { select: { id: true, name: true }, take: 4 },
        },
      }),
      prisma.owner.count({ where }),
      audRatesFromMarket(),
    ]);
    const fees = await platformFeesByOwner(owners.map((owner) => owner.id));
    return { total, fx, owners: owners.map((owner) => ({ ...owner, fees: fees.get(owner.id) ?? [] })) };
  }));

  server.registerTool("get_owner", {
    description: "Owner detail with LTV, payment ledger and AI usage.",
    inputSchema: z.object({ ownerId: z.string() }),
  }, async ({ ownerId }) => runTool(async () => {
    const owner = await prisma.owner.findUnique({
      where: { id: ownerId },
      select: {
        id: true, businessName: true, contactEmail: true, contactPhone: true, subscriptionPlan: true,
        subscriptionStatus: true, lifetimeAccess: true, lifetimePaidCents: true, monthlyFeeCents: true,
        billingCurrency: true, pricingModel: true, deletedAt: true, stripeCustomerId: true,
        stripeSubscriptionId: true, stripeAccountId: true, betaFeatures: true, referralCode: true,
        user: { select: { id: true, email: true, role: true, name: true } },
        stands: { select: { id: true, name: true, slug: true } },
        referredBy: { select: { businessName: true, referralCode: true } },
      },
    });
    if (!owner) throw new Error("Owner not found");
    const [fx, fees, sales, ledger, ai] = await Promise.all([
      audRatesFromMarket(),
      platformFeesByOwner([owner.id]),
      salesByOwner([owner.id]),
      loadOwnerPaymentLedger({
        ownerId: owner.id,
        stripeCustomerId: owner.stripeCustomerId,
        stripeAccountId: owner.stripeAccountId,
      }),
      ownerAiUsage(owner.id),
    ]);
    return { owner, fx, fees: fees.get(owner.id) ?? [], sales: sales.get(owner.id) ?? [], ledger, ai };
  }));

  server.registerTool("list_users", {
    description: "Platform users with role and owner link.",
    inputSchema: z.object({ q: z.string().optional(), page: z.number().int().min(1).optional() }),
  }, async ({ q, page }) => runTool(async () => {
    const take = 50;
    const skip = ((page ?? 1) - 1) * take;
    const query = (q ?? "").trim();
    const where: Prisma.UserWhereInput = query
      ? { OR: [{ email: { contains: query, mode: "insensitive" } }, { name: { contains: query, mode: "insensitive" } }] }
      : {};
    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where, skip, take, orderBy: { createdAt: "desc" },
        select: {
          id: true, name: true, email: true, role: true, createdAt: true,
          owner: { select: { id: true, businessName: true, deletedAt: true } },
        },
      }),
      prisma.user.count({ where }),
    ]);
    return { total, users };
  }));
}
