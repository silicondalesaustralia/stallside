import { z } from "zod";

const id = z.string().min(1);
export const textAlignSchema = z.enum(["left", "center", "right"]);
export const imageSizeSchema = z.enum(["sm", "md", "lg", "full"]);

export type TextAlign = z.infer<typeof textAlignSchema>;
export type ImageSize = z.infer<typeof imageSizeSchema>;

export const heroBlockSchema = z.object({
  id,
  type: z.literal("hero"),
  imageUrl: z.string().optional(),
  alt: z.string().optional(),
  heading: z.string().optional(),
  subheading: z.string().optional(),
  align: textAlignSchema.optional(),
  imageSize: imageSizeSchema.optional(),
});
export const textBlockSchema = z.object({
  id,
  type: z.literal("text"),
  /** Sanitized at compile time. */
  html: z.string(),
  align: textAlignSchema.optional(),
});
export const buttonBlockSchema = z.object({
  id,
  type: z.literal("button"),
  label: z.string(),
  url: z.string(),
  align: z.enum(["left", "center", "full"]).optional(),
});
export const dividerBlockSchema = z.object({ id, type: z.literal("divider") });
export const imageBlockSchema = z.object({
  id,
  type: z.literal("image"),
  imageUrl: z.string(),
  alt: z.string().optional(),
  href: z.string().optional(),
  size: imageSizeSchema.optional(),
  align: textAlignSchema.optional(),
});
export const logoBlockSchema = z.object({
  id,
  type: z.literal("logo"),
  imageUrl: z.string(),
  alt: z.string().optional(),
  href: z.string().optional(),
  size: imageSizeSchema.optional(),
  align: textAlignSchema.optional(),
});
export const productsBlockSchema = z.object({
  id,
  type: z.literal("products"),
  productIds: z.array(z.string()),
  /** Cards per row. */
  columns: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  /** Max products shown (from the curated list). */
  limit: z.number().int().min(1).max(12).optional(),
  /** Cap for square product thumbs (especially useful with 1 card per row). */
  imageSize: imageSizeSchema.optional(),
  buttonLabel: z.string().optional(),
  showButton: z.boolean().optional(),
});
/** Dynamic abandoned-checkout / order lines filled at send time. */
export const cartBlockSchema = z.object({
  id,
  type: z.literal("cart"),
  limit: z.number().int().min(1).max(20).optional(),
  imageSize: imageSizeSchema.optional(),
  align: textAlignSchema.optional(),
  showTotal: z.boolean().optional(),
  buttonLabel: z.string().optional(),
  showButton: z.boolean().optional(),
});
export const categoryBlockSchema = z.object({
  id,
  type: z.literal("category"),
  categoryId: z.string(),
  label: z.string().optional(),
  imageUrl: z.string().optional(),
  href: z.string().optional(),
  align: textAlignSchema.optional(),
});
export const spacerBlockSchema = z.object({
  id,
  type: z.literal("spacer"),
  size: z.enum(["sm", "md", "lg"]).optional(),
});

export const emailBlockSchema = z.discriminatedUnion("type", [
  heroBlockSchema,
  textBlockSchema,
  buttonBlockSchema,
  dividerBlockSchema,
  imageBlockSchema,
  logoBlockSchema,
  productsBlockSchema,
  cartBlockSchema,
  categoryBlockSchema,
  spacerBlockSchema,
]);

export const emailDocumentSchema = z.object({
  version: z.literal(1),
  brand: z
    .object({
      primaryColor: z.string().optional(),
      buttonColor: z.string().optional(),
      buttonTextColor: z.string().optional(),
      saleBadgeColor: z.string().optional(),
      saleBadgeTextColor: z.string().optional(),
    })
    .optional(),
  blocks: z.array(emailBlockSchema),
});

export type EmailBlock = z.infer<typeof emailBlockSchema>;
export type EmailBlockType = EmailBlock["type"];
export type EmailDocument = z.infer<typeof emailDocumentSchema>;
export type EmailBrand = NonNullable<EmailDocument["brand"]>;

/** Works in Node and the browser (no node:crypto). */
export function newBlockId(): string {
  const rand =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 12)
      : Math.random().toString(36).slice(2, 14).padEnd(12, "0");
  return `blk_${rand}`;
}

export function createDefaultDocument(): EmailDocument {
  return {
    version: 1,
    blocks: [
      { id: newBlockId(), type: "hero", heading: "Fresh from the farm", align: "left" },
      { id: newBlockId(), type: "text", html: "<p>Write your message here.</p>", align: "left" },
      { id: newBlockId(), type: "button", label: "Shop now", url: "", align: "center" },
    ],
  };
}

export type LegacyCampaignFields = {
  heading?: string | null;
  body?: string | null;
  imageUrl?: string | null;
  ctaLabel?: string | null;
  ctaUrl?: string | null;
};

export function documentFromLegacyFields(f: LegacyCampaignFields): EmailDocument {
  const blocks: EmailBlock[] = [];
  const heading = f.heading?.trim();
  const imageUrl = f.imageUrl?.trim();
  if (heading || imageUrl) {
    blocks.push({
      id: newBlockId(),
      type: "hero",
      ...(imageUrl ? { imageUrl } : {}),
      ...(heading ? { heading } : {}),
      align: "left",
    });
  }
  const body = f.body?.trim();
  if (body) {
    const html = /<[a-z][\s\S]*>/i.test(body)
      ? body
      : `<p>${body.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n/g, "<br/>")}</p>`;
    blocks.push({ id: newBlockId(), type: "text", html, align: "left" });
  }
  const label = f.ctaLabel?.trim();
  const url = f.ctaUrl?.trim();
  if (label && url) {
    blocks.push({ id: newBlockId(), type: "button", label, url, align: "left" });
  }
  return { version: 1, blocks };
}

/** Parse stored JSON. Returns null when missing or invalid. */
export function parseEmailDocument(raw: unknown): EmailDocument | null {
  if (raw == null) return null;
  const value: unknown = typeof raw === "string" ? safeJson(raw) : raw;
  const parsed = emailDocumentSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function safeJson(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}
