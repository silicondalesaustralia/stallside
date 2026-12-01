/** Turn Stripe/Square/PayPal errors into short messages a seller can act on. */
export function sellerRefundError(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error ?? "");
  const lower = msg.toLowerCase();

  if (lower.includes("application fee")) {
    return "Couldn't complete the refund. Try again — if it keeps failing, contact support.";
  }
  if (
    lower.includes("already been refunded") ||
    lower.includes("charge_already_refunded") ||
    lower.includes("capture_fully_refunded")
  ) {
    return "This payment was already refunded.";
  }
  if (lower.includes("amount_too_large") || lower.includes("exceeds") || lower.includes("greater than")) {
    return "That's more than is left to refund on this order.";
  }
  if (lower.includes("insufficient") || lower.includes("balance")) {
    return "The payment provider couldn't process this refund right now. Try again shortly.";
  }
  if (lower.includes("no such") || lower.includes("resource_missing")) {
    return "We couldn't find this payment to refund. Refresh the page and try again.";
  }
  if (
    lower.includes("not_authorized") ||
    (lower.includes("paypal") &&
      (lower.includes("permission") || lower.includes("authentication")))
  ) {
    return "PayPal didn't allow this refund from Vendl. Reconnect PayPal in Settings, or refund it in PayPal and tap Check refund status.";
  }
  if (lower.includes("authentication") || lower.includes("permission") || lower.includes("reconnect")) {
    return "Reconnect your payment account in Settings, then try the refund again.";
  }

  return "The refund didn't go through. Check the amount and try again, or contact support if it keeps failing.";
}
