import { z } from "zod";
import { getSaasStats } from "@/lib/admin-saas-stats";
import { getSaasSeries } from "@/lib/admin-saas-series";
import { getLtvWindow } from "@/lib/admin-ltv-window";
import { getVendorSalesTotals } from "@/lib/admin-vendor-sales";
import { getAdminSalesWindow } from "@/lib/admin-sales";
import { medianSignupToFirstLiveMs } from "@/lib/signup-timing";
import { resolveDateWindow } from "@/lib/date-range";
import { DEFAULT_TIMEZONE } from "@/lib/stand-timezone";
import { audRatesFromMarket } from "@/lib/fx-to-aud";
import { prisma } from "@/lib/prisma";
import { runTool, type AdminMcpServer } from "@/lib/admin-mcp/tool-kit";

const rangeInput = z.object({
  range: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
});

export function registerPlatformTools(server: AdminMcpServer) {
  server.registerTool("saas_overview", {
    description: "SaaS overview: stats, series, LTV, vendor sales, median time to first live product.",
    inputSchema: rangeInput,
  }, async (input) => runTool(async () => {
    const window = resolveDateWindow({ range: input.range ?? "30d", from: input.from, to: input.to }, DEFAULT_TIMEZONE);
    const rates = await audRatesFromMarket();
    const [saas, series, ltv, vendorSales, sales, medianMs] = await Promise.all([
      getSaasStats(),
      getSaasSeries(window.start, window.end, DEFAULT_TIMEZONE),
      getLtvWindow(window.start, window.end, DEFAULT_TIMEZONE),
      getVendorSalesTotals({ start: window.start, end: window.end }),
      getAdminSalesWindow(window.start, window.end, rates, DEFAULT_TIMEZONE),
      medianSignupToFirstLiveMs(),
    ]);
    return { window: window.label, saas, series, ltv, vendorSales, sales, medianMs };
  }));

  server.registerTool("list_stands", {
    description: "List stands across the platform.",
    inputSchema: z.object({ q: z.string().optional(), page: z.number().int().min(1).optional() }),
  }, async ({ q, page }) => runTool(async () => {
    const take = 50;
    const skip = ((page ?? 1) - 1) * take;
    const where = q ? { OR: [{ name: { contains: q, mode: "insensitive" as const } }, { slug: { contains: q, mode: "insensitive" as const } }] } : {};
    const [stands, total] = await Promise.all([
      prisma.stand.findMany({
        where, skip, take, orderBy: { createdAt: "desc" },
        select: { id: true, name: true, slug: true, isActive: true, currency: true, owner: { select: { id: true, businessName: true, contactEmail: true } }, _count: { select: { products: true, orders: true } } },
      }),
      prisma.stand.count({ where }),
    ]);
    return { total, stands };
  }));

  server.registerTool("list_orders", {
    description: "Latest platform orders.",
    inputSchema: z.object({ take: z.number().int().min(1).max(100).optional() }),
  }, async ({ take }) => runTool(() => prisma.order.findMany({
    orderBy: { createdAt: "desc" },
    take: take ?? 100,
    select: {
      id: true, orderNumber: true, createdAt: true, totalCents: true, currency: true, paymentStatus: true, paymentMethod: true, platformFeeCents: true,
      stand: { select: { name: true, slug: true } },
      owner: { select: { id: true, businessName: true } },
      items: { select: { productNameSnapshot: true, quantity: true, unitPriceCents: true } },
    },
  })));

  server.registerTool("get_order", {
    description: "Get one platform order by id.",
    inputSchema: z.object({ orderId: z.string() }),
  }, async ({ orderId }) => runTool(async () => {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true, orderNumber: true, createdAt: true, totalCents: true, currency: true, paymentStatus: true, paymentMethod: true,
        customerName: true, receiptEmail: true, customerPhone: true, platformFeeCents: true,
        stand: { select: { name: true, slug: true } },
        owner: { select: { id: true, businessName: true } },
        items: { select: { productNameSnapshot: true, quantity: true, unitPriceCents: true } },
      },
    });
    if (!order) throw new Error("Order not found");
    return order;
  }));
}
