"use client";

import type { EmailBlock, ImageSize } from "@/lib/communication/email-document";
import EmailImageField from "./EmailImageField";
import EmailTextToolbar from "./EmailTextToolbar";
import EmailAlignField from "./EmailAlignField";
import EmailImageSizeField from "./EmailImageSizeField";

type ProductOpt = { id: string; name: string };
type CategoryOpt = { id: string; title: string; imageUrl: string | null; href?: string };

const field =
  "mt-1 w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm";

export default function EmailBlockFields({
  block,
  onChange,
  products,
  categories,
}: {
  block: EmailBlock;
  onChange: (b: EmailBlock) => void;
  products: ProductOpt[];
  categories: CategoryOpt[];
}) {
  switch (block.type) {
    case "hero":
      return (
        <div className="space-y-2 text-sm">
          <label className="block">
            Heading
            <input className={field} value={block.heading ?? ""} onChange={(e) => onChange({ ...block, heading: e.target.value })} />
          </label>
          <label className="block">
            Subheading
            <input className={field} value={block.subheading ?? ""} onChange={(e) => onChange({ ...block, subheading: e.target.value })} />
          </label>
          <EmailAlignField value={block.align} onChange={(align) => onChange({ ...block, align })} />
          <EmailImageField
            label="Hero image"
            hero
            hint="Uploads are cropped to 1200×600 (2× email width)."
            value={block.imageUrl ?? ""}
            onChange={(imageUrl) => onChange({ ...block, imageUrl })}
          />
          <EmailImageSizeField
            value={block.imageSize}
            onChange={(imageSize) => onChange({ ...block, imageSize })}
          />
          <label className="block">
            Alt text
            <input className={field} value={block.alt ?? ""} onChange={(e) => onChange({ ...block, alt: e.target.value })} />
          </label>
        </div>
      );
    case "text":
      return (
        <div className="space-y-2">
          <EmailAlignField value={block.align} onChange={(align) => onChange({ ...block, align })} />
          <EmailTextToolbar
            html={block.html}
            onChange={(html) => onChange({ ...block, html })}
          />
        </div>
      );
    case "button":
      return (
        <div className="space-y-2 text-sm">
          <label className="block">
            Label
            <input className={field} value={block.label} onChange={(e) => onChange({ ...block, label: e.target.value })} />
          </label>
          <label className="block">
            Link URL
            <input className={field} value={block.url} placeholder="https://" onChange={(e) => onChange({ ...block, url: e.target.value })} />
          </label>
          <label className="block">
            Align
            <select
              className={field}
              value={block.align ?? "center"}
              onChange={(e) =>
                onChange({
                  ...block,
                  align: e.target.value as "left" | "center" | "full",
                })
              }
            >
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="full">Full width</option>
            </select>
          </label>
        </div>
      );
    case "logo":
      return (
        <div className="space-y-2 text-sm">
          <EmailImageField
            label="Logo image"
            hint="Uses your business logo by default — upload to replace."
            value={block.imageUrl}
            onChange={(imageUrl) => onChange({ ...block, imageUrl })}
          />
          <EmailImageSizeField
            label="Logo size"
            value={block.size ?? "md"}
            onChange={(size: ImageSize) => onChange({ ...block, size })}
          />
          <EmailAlignField value={block.align ?? "center"} onChange={(align) => onChange({ ...block, align })} />
          <label className="block">
            Link URL (optional)
            <input className={field} value={block.href ?? ""} placeholder="Shop home" onChange={(e) => onChange({ ...block, href: e.target.value })} />
          </label>
          <label className="block">
            Alt text
            <input className={field} value={block.alt ?? ""} onChange={(e) => onChange({ ...block, alt: e.target.value })} />
          </label>
        </div>
      );
    case "products": {
      const limit = block.limit ?? 6;
      const selected = block.productIds;
      return (
        <div className="space-y-2 text-sm">
          <p className="text-xs text-[var(--muted)]">
            Curate product cards (thumbnail, title, price, buy button). Pick up to {limit} products.
          </p>
          <label className="block">
            Products in total
            <select
              className={field}
              value={limit}
              onChange={(e) => {
                const nextLimit = Number(e.target.value);
                onChange({
                  ...block,
                  limit: nextLimit,
                  productIds: block.productIds.slice(0, nextLimit),
                });
              }}
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            Cards per row
            <select
              className={field}
              value={block.columns ?? 2}
              onChange={(e) =>
                onChange({ ...block, columns: Number(e.target.value) as 1 | 2 | 3 })
              }
            >
              <option value={1}>1</option>
              <option value={2}>2</option>
              <option value={3}>3</option>
            </select>
          </label>
          <EmailImageSizeField
            label="Card image size"
            value={block.imageSize ?? ((block.columns ?? 2) === 1 ? "md" : "full")}
            onChange={(imageSize) => onChange({ ...block, imageSize })}
          />
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={block.showButton !== false}
              onChange={(e) => onChange({ ...block, showButton: e.target.checked ? undefined : false })}
            />
            Show buy button on each card
          </label>
          {block.showButton !== false ? (
            <label className="block">
              Button label
              <input
                className={field}
                value={block.buttonLabel ?? "Shop"}
                maxLength={24}
                onChange={(e) => onChange({ ...block, buttonLabel: e.target.value })}
              />
            </label>
          ) : null}
          <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-[var(--line)] p-2">
            {products.map((p) => {
              const on = selected.includes(p.id);
              const atCap = !on && selected.length >= limit;
              return (
                <label key={p.id} className={`flex items-center gap-2 ${atCap ? "opacity-50" : ""}`}>
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={atCap}
                    onChange={() => {
                      const productIds = on
                        ? selected.filter((id) => id !== p.id)
                        : [...selected, p.id].slice(0, limit);
                      onChange({ ...block, productIds });
                    }}
                  />
                  <span>{p.name}</span>
                </label>
              );
            })}
          </div>
          <p className="text-xs text-[var(--muted)]">
            {selected.length}/{limit} selected
          </p>
        </div>
      );
    }
    case "cart":
      return (
        <div className="space-y-2 text-sm">
          <p className="text-xs text-[var(--muted)]">
            Shows this customer&apos;s abandoned checkout items when the email sends. Preview uses
            sample products.
          </p>
          <EmailImageSizeField
            label="Thumbnail size"
            value={block.imageSize ?? "md"}
            onChange={(imageSize) => onChange({ ...block, imageSize })}
          />
          <EmailAlignField
            value={block.align ?? "left"}
            onChange={(align) => onChange({ ...block, align })}
          />
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={block.showTotal !== false}
              onChange={(e) => onChange({ ...block, showTotal: e.target.checked ? undefined : false })}
            />
            Show order total
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={block.showButton !== false}
              onChange={(e) => onChange({ ...block, showButton: e.target.checked ? undefined : false })}
            />
            Show complete-order button
          </label>
          {block.showButton !== false ? (
            <label className="block">
              Button label
              <input
                className={field}
                value={block.buttonLabel ?? "Complete order"}
                maxLength={32}
                onChange={(e) => onChange({ ...block, buttonLabel: e.target.value })}
              />
            </label>
          ) : null}
        </div>
      );
    case "category":
      return (
        <div className="space-y-2 text-sm">
          <label className="block">
            Category
            <select
              className={field}
              value={block.categoryId}
              onChange={(e) => {
                const c = categories.find((x) => x.id === e.target.value);
                onChange({
                  ...block,
                  categoryId: e.target.value,
                  label: c?.title ?? block.label,
                  imageUrl: c?.imageUrl ?? block.imageUrl,
                  href: c?.href ?? block.href,
                });
              }}
            >
              <option value="">Choose…</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            Label override
            <input className={field} value={block.label ?? ""} onChange={(e) => onChange({ ...block, label: e.target.value })} />
          </label>
          <EmailAlignField value={block.align} onChange={(align) => onChange({ ...block, align })} />
          <EmailImageField
            label="Category image (optional)"
            value={block.imageUrl ?? ""}
            onChange={(imageUrl) => onChange({ ...block, imageUrl })}
          />
        </div>
      );
    case "image":
      return (
        <div className="space-y-2 text-sm">
          <EmailImageField
            label="Image"
            value={block.imageUrl}
            onChange={(imageUrl) => onChange({ ...block, imageUrl })}
          />
          <EmailImageSizeField
            value={block.size}
            onChange={(size) => onChange({ ...block, size })}
          />
          <EmailAlignField value={block.align ?? "center"} onChange={(align) => onChange({ ...block, align })} />
          <label className="block">
            Alt text
            <input className={field} value={block.alt ?? ""} onChange={(e) => onChange({ ...block, alt: e.target.value })} />
          </label>
          <label className="block">
            Link URL (optional)
            <input className={field} value={block.href ?? ""} onChange={(e) => onChange({ ...block, href: e.target.value })} />
          </label>
        </div>
      );
    case "spacer":
      return (
        <label className="block text-sm">
          Size
          <select
            className={field}
            value={block.size ?? "md"}
            onChange={(e) => onChange({ ...block, size: e.target.value as "sm" | "md" | "lg" })}
          >
            <option value="sm">Small</option>
            <option value="md">Medium</option>
            <option value="lg">Large</option>
          </select>
        </label>
      );
    case "divider":
      return <p className="text-xs text-[var(--muted)]">A horizontal rule across the email.</p>;
  }
}
