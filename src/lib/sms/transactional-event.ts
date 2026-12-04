import { prisma } from "@/lib/prisma";

export type TransactionalEventRef = {
  /** Currently supported: order */
  type: "order";
  id: string;
};

/**
 * Transactional consent exemptions require a real tenant-owned event.
 * Vars must be derived from that event on the server — never trust client free-form.
 */
export async function loadTrustedTransactionalContext(input: {
  ownerId: string;
  customerId: string;
  event: TransactionalEventRef;
}): Promise<
  | { ok: true; vars: Record<string, string> }
  | { ok: false; reason: string }
> {
  if (input.event.type !== "order") {
    return { ok: false, reason: "unsupported_transactional_event" };
  }
  const order = await prisma.order.findFirst({
    where: {
      id: input.event.id,
      ownerId: input.ownerId,
    },
    select: {
      id: true,
      orderNumber: true,
      ownerId: true,
      customerId: true,
    },
  });
  if (!order) return { ok: false, reason: "transactional_event_not_found" };
  if (order.ownerId !== input.ownerId) {
    return { ok: false, reason: "transactional_event_tenant_mismatch" };
  }
  // Prefer binding to the same customer when the order has customerId.
  if (order.customerId && order.customerId !== input.customerId) {
    return { ok: false, reason: "transactional_event_customer_mismatch" };
  }
  return {
    ok: true,
    vars: {
      orderRef: order.orderNumber,
      orderId: order.id,
    },
  };
}
