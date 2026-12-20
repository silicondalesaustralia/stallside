import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { loadDashboardHomeData } from "@/lib/dashboard/home";
import { loadOrdersPage } from "@/lib/orders/load-orders-page";
import { resolveDateWindow } from "@/lib/date-range";
import { resolveStandTimezone } from "@/lib/stand-timezone";
import { requireOpenOwner, resolveOwnerStand } from "@/lib/admin-mcp/owner-scope";
import { runTool, type AdminMcpServer } from "@/lib/admin-mcp/tool-kit";

const ownerStand = z.object({
  ownerId: z.string(),
  standId: z.string().optional(),
  range: z.string().optional(),
});

export function registerInspectTools(server: AdminMcpServer) {
  server.registerTool("inspect_owner_dashboard", {
    description: "Read an owner dashboard home as super-admin.",
    inputSchema: ownerStand,
  }, async ({ ownerId, standId, range }) => runTool(async () => {
    const stand = await resolveOwnerStand(ownerId, standId);
    const timeZone = resolveStandTimezone(stand.timezone);
    const window = resolveDateWindow({ range: range ?? "30d" }, timeZone);
    const monthStart = new Date(window.end.getFullYear(), window.end.getMonth(), 1);
    return loadDashboardHomeData({
      ownerId, standId: stand.id, window, timeZone, monthStart, loadUpgradeSignals: false,
    });
  }));

  server.registerTool("inspect_owner_orders", {
    description: "Read an owner's orders as super-admin.",
    inputSchema: ownerStand,
  }, async ({ ownerId, standId, range }) => runTool(async () => {
    const stand = await resolveOwnerStand(ownerId, standId);
    const window = resolveDateWindow({ range: range ?? "30d" }, resolveStandTimezone(stand.timezone));
    return loadOrdersPage({ ownerId, standId: stand.id, window });
  }));

  server.registerTool("inspect_owner_order", {
    description: "Read one owner order as super-admin.",
    inputSchema: z.object({ ownerId: z.string(), orderId: z.string() }),
  }, async ({ ownerId, orderId }) => runTool(async () => {
    await requireOpenOwner(ownerId);
    const order = await prisma.order.findFirst({
      where: { id: orderId, ownerId },
      select: {
        id: true, orderNumber: true, createdAt: true, totalCents: true, currency: true, paymentStatus: true,
        customerName: true, receiptEmail: true, customerPhone: true,
        items: { select: { productNameSnapshot: true, quantity: true, unitPriceCents: true } },
      },
    });
    if (!order) throw new Error("Order not found");
    return order;
  }));

  server.registerTool("inspect_owner_products", {
    description: "Read an owner's products as super-admin.",
    inputSchema: ownerStand,
  }, async ({ ownerId, standId }) => runTool(async () => {
    const stand = await resolveOwnerStand(ownerId, standId);
    return prisma.product.findMany({
      where: { ownerId, standId: stand.id },
      orderBy: { name: "asc" },
      take: 200,
      select: { id: true, name: true, slug: true, priceCents: true, stockQuantity: true, isActive: true, isArchived: true },
    });
  }));

  server.registerTool("inspect_owner_customers", {
    description: "Read an owner's customers as super-admin.",
    inputSchema: z.object({ ownerId: z.string() }),
  }, async ({ ownerId }) => runTool(async () => {
    await requireOpenOwner(ownerId);
    return prisma.customer.findMany({
      where: { ownerId },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: { id: true, name: true, email: true, phone: true, createdAt: true },
    });
  }));

  server.registerTool("inspect_owner_settings", {
    description: "Read an owner's plan and payment flags as super-admin.",
    inputSchema: z.object({ ownerId: z.string() }),
  }, async ({ ownerId }) => runTool(async () => {
    const owner = await requireOpenOwner(ownerId);
    const stands = await prisma.stand.findMany({
      where: { ownerId },
      select: { id: true, name: true, slug: true, isActive: true, currency: true, timezone: true },
    });
    return { owner, stands };
  }));
}
