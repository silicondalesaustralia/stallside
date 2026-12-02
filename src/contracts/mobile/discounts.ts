import { z } from "zod";

export const DISCOUNT_TYPES = ["PERCENT_OFF", "FIXED_OFF", "FREE_DELIVERY"] as const;
export type DiscountType = (typeof DISCOUNT_TYPES)[number];

export const DISCOUNT_APPLY_MODES = ["CODE", "AUTOMATIC"] as const;
export type DiscountApplyMode = (typeof DISCOUNT_APPLY_MODES)[number];

export const DISCOUNT_TRIGGERS = [
  "MIN_SPEND",
  "MIN_QUANTITY",
  "CART_CONTAINS",
  "BUNDLE",
  "RETURNING_CUSTOMER",
  "WEEKDAY",
  "FULFILMENT",
] as const;
export type DiscountTrigger = (typeof DISCOUNT_TRIGGERS)[number];

export const DISCOUNT_FULFILMENTS = ["ANY", "COLLECT", "DELIVER"] as const;

/** Discount form values; the web form and the app both send this shape. */
export const discountInput = z
  .object({
    applyMode: z.enum(DISCOUNT_APPLY_MODES),
    trigger: z.enum(DISCOUNT_TRIGGERS),
    code: z.string().trim().max(30),
    name: z.string().trim().max(80),
    type: z.enum(DISCOUNT_TYPES),
    value: z.string().trim().max(12),
    minOrder: z.string().trim().max(12),
    minQuantity: z.string().trim().max(4),
    weekdays: z.array(z.number().int().min(0).max(6)).max(7),
    fulfilment: z.enum(DISCOUNT_FULFILMENTS),
    wholeOrder: z.boolean(),
    categoryIds: z.array(z.string().min(1)).max(500),
    productIds: z.array(z.string().min(1)).max(2000),
    showOnWebsite: z.boolean(),
    showAtStall: z.boolean(),
    startsOn: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/),
    endsOn: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/),
    usageLimit: z.string().trim().max(7),
    perCustomerLimit: z.string().trim().max(4),
    firstOrderOnly: z.boolean(),
    isActive: z.boolean(),
    ctaTease: z.string().trim().max(120),
    ctaProgress: z.string().trim().max(120),
    ctaApplied: z.string().trim().max(120),
    ctaShowHeader: z.boolean(),
    ctaShowCart: z.boolean(),
    ctaShowShop: z.boolean(),
    ctaShowProduct: z.boolean(),
  })
  .superRefine((d, ctx) => {
    if (d.applyMode === "CODE" && d.code.trim().length < 2) {
      ctx.addIssue({ code: "custom", message: "Enter a code of at least 2 characters.", path: ["code"] });
    }
  });
export type DiscountInputValues = z.infer<typeof discountInput>;

export const EMPTY_DISCOUNT_INPUT: DiscountInputValues = {
  applyMode: "CODE",
  trigger: "MIN_SPEND",
  code: "",
  name: "",
  type: "PERCENT_OFF",
  value: "",
  minOrder: "",
  minQuantity: "",
  weekdays: [],
  fulfilment: "ANY",
  wholeOrder: true,
  categoryIds: [],
  productIds: [],
  showOnWebsite: true,
  showAtStall: true,
  startsOn: "",
  endsOn: "",
  usageLimit: "",
  perCustomerLimit: "1",
  firstOrderOnly: false,
  isActive: true,
  ctaTease: "",
  ctaProgress: "",
  ctaApplied: "",
  ctaShowHeader: true,
  ctaShowCart: true,
  ctaShowShop: false,
  ctaShowProduct: false,
};

export const discountsQuery = z.object({ standId: z.string().min(1) });

export const mobileDiscountRow = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string().nullable(),
  summary: z.string(),
  uses: z.string(),
  status: z.string().nullable(),
  isActive: z.boolean(),
  applyMode: z.enum(DISCOUNT_APPLY_MODES).optional(),
});
export type MobileDiscountRow = z.infer<typeof mobileDiscountRow>;

export const discountsResponse = z.object({ discounts: z.array(mobileDiscountRow) });
export type DiscountsResponse = z.infer<typeof discountsResponse>;

export const discountDetail = z.object({ id: z.string(), input: discountInput });
export type DiscountDetail = z.infer<typeof discountDetail>;

export const createDiscountBody = z.object({ standId: z.string().min(1), input: discountInput });
export const updateDiscountBody = z.object({ input: discountInput });
export const discountActiveBody = z.object({ isActive: z.boolean() });
export const discountSaveResponse = z.object({ id: z.string() });
export type DiscountSaveResponse = z.infer<typeof discountSaveResponse>;
