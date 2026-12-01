import assert from "node:assert/strict";
import test from "node:test";
import {
  paypalAmountWithBreakdown,
  paypalMoneyValue,
  paypalShippingUnit,
} from "./paypal-shipping";

test("paypalMoneyValue formats cents", () => {
  assert.equal(paypalMoneyValue(1400), "14.00");
  assert.equal(paypalMoneyValue(0), "0.00");
});

test("shipping unit maps Vendl delivery fields", () => {
  const unit = paypalShippingUnit({
    fullName: "Alex Rider",
    addressLine1: "12 Farm Lane",
    suburb: "Adelaide",
    postcode: "5000",
    countryCode: "au",
  });
  assert.deepEqual(unit, {
    name: { full_name: "Alex Rider" },
    type: "SHIPPING",
    address: {
      address_line_1: "12 Farm Lane",
      admin_area_2: "Adelaide",
      postal_code: "5000",
      country_code: "AU",
    },
  });
});

test("amount breakdown separates shipping", () => {
  const amount = paypalAmountWithBreakdown({
    currency: "aud",
    totalCents: 1900,
    shippingCents: 500,
  });
  assert.deepEqual(amount, {
    currency_code: "AUD",
    value: "19.00",
    breakdown: {
      item_total: { currency_code: "AUD", value: "14.00" },
      shipping: { currency_code: "AUD", value: "5.00" },
    },
  });
});

test("zero shipping keeps a flat amount", () => {
  const amount = paypalAmountWithBreakdown({
    currency: "AUD",
    totalCents: 1400,
    shippingCents: 0,
  });
  assert.deepEqual(amount, {
    currency_code: "AUD",
    value: "14.00",
  });
});
