"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useState } from "react";
import {
  createDefaultDocument,
  newBlockId,
  type EmailBlock,
  type EmailBlockType,
  type EmailDocument,
} from "@/lib/communication/email-document";
import EmailBlockFields from "./EmailBlockFields";

type ProductOpt = { id: string; name: string; imageUrl?: string | null };
type CategoryOpt = { id: string; title: string; imageUrl: string | null; href?: string };

const ADD: { type: EmailBlockType; label: string }[] = [
  { type: "logo", label: "Logo" },
  { type: "hero", label: "Hero" },
  { type: "text", label: "Text" },
  { type: "button", label: "Button" },
  { type: "products", label: "Product cards" },
  { type: "cart", label: "Order card" },
  { type: "category", label: "Category" },
  { type: "image", label: "Image" },
  { type: "divider", label: "Divider" },
  { type: "spacer", label: "Spacer" },
];

const BLOCK_LABEL: Record<EmailBlockType, string> = {
  logo: "Logo",
  hero: "Hero",
  text: "Text",
  button: "Button",
  products: "Product cards",
  cart: "Order card",
  category: "Category",
  image: "Image",
  divider: "Divider",
  spacer: "Spacer",
};

function emptyBlock(type: EmailBlockType, opts: { shopUrl: string; logoUrl: string }): EmailBlock {
  const id = newBlockId();
  switch (type) {
    case "hero":
      return { id, type, heading: "Fresh this week", align: "left", imageSize: "full" };
    case "text":
      return { id, type, html: "<p></p>", align: "left" };
    case "button":
      return { id, type, label: "Shop now", url: "", align: "center" };
    case "products":
      return {
        id,
        type,
        productIds: [],
        columns: 2,
        limit: 6,
        imageSize: "md",
        buttonLabel: "Shop",
        showButton: true,
      };
    case "cart":
      return {
        id,
        type,
        imageSize: "md",
        align: "left",
        showTotal: true,
        showButton: true,
        buttonLabel: "Complete order",
      };
    case "category":
      return { id, type, categoryId: "", align: "left" };
    case "image":
      return { id, type, imageUrl: "", size: "full", align: "center" };
    case "logo":
      return {
        id,
        type,
        imageUrl: opts.logoUrl,
        href: opts.shopUrl,
        size: "md",
        align: "center",
        alt: "Logo",
      };
    case "divider":
      return { id, type };
    case "spacer":
      return { id, type, size: "md" };
  }
}

export default function EmailBlockEditor({
  document,
  onChange,
  products,
  categories,
  shopUrl,
  logoUrl = "",
  siteBrand,
  /** Extra block types (e.g. cart for abandoned-cart sequences). */
  extraBlockTypes = [],
}: {
  document: EmailDocument;
  onChange: (doc: EmailDocument) => void;
  products: ProductOpt[];
  categories: CategoryOpt[];
  shopUrl: string;
  logoUrl?: string;
  /** Website colours — used for “Reset to site colours”. */
  siteBrand?: EmailDocument["brand"];
  extraBlockTypes?: EmailBlockType[];
}) {
  const blocks = document.blocks;
  const addButtons = ADD.filter(
    (b) => b.type !== "cart" || extraBlockTypes.includes("cart"),
  );
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);

  function setBlocks(next: EmailBlock[]) {
    onChange({ ...document, blocks: next });
  }

  function update(i: number, block: EmailBlock) {
    setBlocks(blocks.map((b, idx) => (idx === i ? block : b)));
  }

  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= blocks.length) return;
    const next = [...blocks];
    const tmp = next[i]!;
    next[i] = next[j]!;
    next[j] = tmp;
    setBlocks(next);
  }

  function onDrop(to: number) {
    if (dragFrom == null || dragFrom === to) {
      setDragFrom(null);
      setOver(null);
      return;
    }
    const next = [...blocks];
    const [item] = next.splice(dragFrom, 1);
    if (!item) return;
    next.splice(to, 0, item);
    setBlocks(next);
    setDragFrom(null);
    setOver(null);
  }

  const brand = document.brand ?? {};

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">Email content</p>
        <button
          type="button"
          className="text-xs font-medium text-[var(--muted)] underline"
          onClick={() => onChange(createDefaultDocument())}
        >
          Reset to starter
        </button>
      </div>

      <div className="grid gap-2 rounded-lg border border-[var(--line)] bg-white p-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-3 lg:col-span-5">
          <p className="text-xs font-semibold text-[var(--muted)]">Brand colours</p>
          {siteBrand ? (
            <button
              type="button"
              className="text-xs font-medium text-[var(--muted)] underline"
              onClick={() => onChange({ ...document, brand: { ...siteBrand } })}
            >
              Reset to site colours
            </button>
          ) : null}
        </div>
        <label className="text-xs">
          Heading
          <input
            type="color"
            className="mt-1 h-9 w-full cursor-pointer rounded border border-[var(--line)]"
            value={brand.primaryColor || "#1a1a1a"}
            onChange={(e) =>
              onChange({
                ...document,
                brand: { ...brand, primaryColor: e.target.value },
              })
            }
          />
        </label>
        <label className="text-xs">
          Button
          <input
            type="color"
            className="mt-1 h-9 w-full cursor-pointer rounded border border-[var(--line)]"
            value={brand.buttonColor || "#2e7d3f"}
            onChange={(e) =>
              onChange({
                ...document,
                brand: { ...brand, buttonColor: e.target.value },
              })
            }
          />
        </label>
        <label className="text-xs">
          Button text
          <input
            type="color"
            className="mt-1 h-9 w-full cursor-pointer rounded border border-[var(--line)]"
            value={brand.buttonTextColor || "#ffffff"}
            onChange={(e) =>
              onChange({
                ...document,
                brand: { ...brand, buttonTextColor: e.target.value },
              })
            }
          />
        </label>
        <label className="text-xs">
          Sale badge
          <input
            type="color"
            className="mt-1 h-9 w-full cursor-pointer rounded border border-[var(--line)]"
            value={brand.saleBadgeColor || "#8a2e2e"}
            onChange={(e) =>
              onChange({
                ...document,
                brand: { ...brand, saleBadgeColor: e.target.value },
              })
            }
          />
        </label>
        <label className="text-xs">
          Sale text
          <input
            type="color"
            className="mt-1 h-9 w-full cursor-pointer rounded border border-[var(--line)]"
            value={brand.saleBadgeTextColor || "#ffffff"}
            onChange={(e) =>
              onChange({
                ...document,
                brand: { ...brand, saleBadgeTextColor: e.target.value },
              })
            }
          />
        </label>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {addButtons.map((a) => (
          <button
            key={a.type}
            type="button"
            className="rounded-lg border border-[var(--line)] bg-white px-2.5 py-1.5 text-xs font-semibold hover:bg-[var(--wash)]"
            onClick={() => {
              const block = emptyBlock(a.type, { shopUrl, logoUrl });
              if (block.type === "button" && shopUrl) block.url = shopUrl;
              if (block.type === "logo" && !block.imageUrl && logoUrl) block.imageUrl = logoUrl;
              if (block.type === "category" && categories[0]) {
                block.categoryId = categories[0].id;
                block.label = categories[0].title;
                block.imageUrl = categories[0].imageUrl ?? undefined;
                block.href = categories[0].href;
              }
              setBlocks([...blocks, block]);
            }}
          >
            + {a.label}
          </button>
        ))}
      </div>

      {blocks.length === 0 ? (
        <p className="text-sm text-[var(--muted)]">Add a block to start building the email.</p>
      ) : (
        <p className="text-xs text-[var(--muted)]">Drag blocks by the handle to reorder.</p>
      )}

      <ul className="flex flex-col gap-3">
        {blocks.map((block, i) => (
          <li
            key={block.id}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(i);
            }}
            onDrop={(e) => {
              e.preventDefault();
              onDrop(i);
            }}
            className={`rounded-xl border bg-white p-3 ${
              over === i && dragFrom !== i
                ? "border-[var(--leaf)] ring-2 ring-[var(--leaf)]/30"
                : "border-[var(--line)]"
            } ${dragFrom === i ? "opacity-60" : ""}`}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  draggable
                  onDragStart={() => setDragFrom(i)}
                  onDragEnd={() => {
                    setDragFrom(null);
                    setOver(null);
                  }}
                  className="cursor-grab select-none rounded px-1 text-[var(--muted)] active:cursor-grabbing"
                  title="Drag to reorder"
                  aria-label="Drag to reorder"
                >
                  ⋮⋮
                </button>
                <span className="text-xs font-semibold text-[var(--muted)]">
                  {BLOCK_LABEL[block.type]}
                </span>
              </div>
              <div className="flex gap-1">
                <button type="button" className="rounded border border-[var(--line)] px-2 py-0.5 text-xs" onClick={() => move(i, -1)} disabled={i === 0}>
                  <ArrowUp aria-hidden className="size-3.5" />
                </button>
                <button type="button" className="rounded border border-[var(--line)] px-2 py-0.5 text-xs" onClick={() => move(i, 1)} disabled={i === blocks.length - 1}>
                  <ArrowDown aria-hidden className="size-3.5" />
                </button>
                <button
                  type="button"
                  className="rounded border border-[var(--line)] px-2 py-0.5 text-xs text-[var(--warn)]"
                  onClick={() => setBlocks(blocks.filter((_, idx) => idx !== i))}
                >
                  Remove
                </button>
              </div>
            </div>
            <EmailBlockFields
              block={block}
              onChange={(b) => update(i, b)}
              products={products}
              categories={categories}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
