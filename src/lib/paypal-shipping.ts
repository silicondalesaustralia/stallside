/** PayPal money string from integer cents. */
export function paypalMoneyValue(cents: number): string {
  return (Math.max(0, Math.round(cents)) / 100).toFixed(2);
}

export type PayPalShippingAddressInput = {
  fullName: string;
  addressLine1: string;
  suburb: string;
  postcode: string;
  countryCode: string;
};

/** Build purchase_unit.shipping for Seller Protection on shipped goods. */
export function paypalShippingUnit(input: PayPalShippingAddressInput) {
  const country = input.countryCode.trim().toUpperCase() || "AU";
  return {
    name: { full_name: input.fullName.slice(0, 300) },
    type: "SHIPPING" as const,
    address: {
      address_line_1: input.addressLine1.slice(0, 300),
      admin_area_2: input.suburb.slice(0, 120),
      postal_code: input.postcode.slice(0, 60),
      country_code: country.slice(0, 2),
    },
  };
}

/** Amount + optional item/shipping breakdown (must sum to the total). */
export function paypalAmountWithBreakdown(input: {
  currency: string;
  totalCents: number;
  shippingCents?: number;
}) {
  const currency = input.currency.toUpperCase();
  const total = Math.max(0, Math.round(input.totalCents));
  const shipping = Math.max(0, Math.round(input.shippingCents ?? 0));
  const itemTotal = Math.max(0, total - shipping);
  const amount: Record<string, unknown> = {
    currency_code: currency,
    value: paypalMoneyValue(total),
  };
  if (shipping > 0 || itemTotal !== total) {
    amount.breakdown = {
      item_total: { currency_code: currency, value: paypalMoneyValue(itemTotal) },
      shipping: { currency_code: currency, value: paypalMoneyValue(shipping) },
    };
  }
  return amount;
}
