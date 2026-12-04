"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { compileEmailDocument } from "@/lib/communication/email-compile";
import type { EmailDocument } from "@/lib/communication/email-document";
import type { CartView, ProductView } from "@/lib/communication/email-compile-blocks";
import { formatMoney } from "@/lib/money";
import { isOnSale, salePercentOff } from "@/lib/product-sale-price";

type ProductOpt = {
  id: string;
  name: string;
  imageUrl?: string | null;
  priceCents?: number;
  compareAtPriceCents?: number | null;
  currency?: string;
  href?: string;
};

/** Live compiled email preview (600px shell). */
export default function CommunicationEmailPreview({
  document,
  businessName,
  subject,
  previewText,
  shopUrl,
  products,
}: {
  document: EmailDocument;
  businessName: string;
  subject: string;
  previewText: string;
  shopUrl: string;
  products: ProductOpt[];
}) {
  const deferred = useDeferredValue({ document, subject, previewText });
  const [mode, setMode] = useState<"desktop" | "mobile">("desktop");

  const productViews: ProductView[] = useMemo(
    () =>
      products.map((p) => {
        const currency = p.currency || "AUD";
        const onSale =
          p.priceCents != null && isOnSale(p.priceCents, p.compareAtPriceCents);
        return {
          id: p.id,
          name: p.name,
          priceLabel: p.priceCents != null ? formatMoney(p.priceCents, currency) : "",
          compareAtLabel: onSale ? formatMoney(p.compareAtPriceCents!, currency) : null,
          percentOff: onSale ? salePercentOff(p.priceCents!, p.compareAtPriceCents) : null,
          imageUrl: p.imageUrl ?? null,
          href: p.href || shopUrl || "#",
        };
      }),
    [products, shopUrl],
  );

  const cartView: CartView | undefined = useMemo(() => {
    if (!deferred.document.blocks.some((b) => b.type === "cart")) return undefined;
    const sample = products.slice(0, 3);
    if (sample.length === 0) {
      return {
        totalLabel: formatMoney(1200, "AUD"),
        checkoutHref: shopUrl || undefined,
        lines: [
          {
            name: "Sample item",
            quantity: 1,
            unitPriceLabel: formatMoney(1200, "AUD"),
            lineTotalLabel: formatMoney(1200, "AUD"),
            imageUrl: null,
          },
        ],
      };
    }
    const currency = sample[0]?.currency || "AUD";
    const lines = sample.map((p) => {
      const unit = p.priceCents ?? 0;
      const qty = 1;
      return {
        name: p.name,
        quantity: qty,
        unitPriceLabel: formatMoney(unit, currency),
        lineTotalLabel: formatMoney(unit * qty, currency),
        imageUrl: p.imageUrl ?? null,
        href: p.href || shopUrl || undefined,
      };
    });
    const total = lines.reduce((sum, _, i) => sum + (sample[i]?.priceCents ?? 0), 0);
    return {
      lines,
      totalLabel: formatMoney(total, currency),
      checkoutHref: shopUrl || undefined,
    };
  }, [deferred.document.blocks, products, shopUrl]);

  const html = useMemo(
    () =>
      compileEmailDocument(deferred.document, {
        businessName,
        preheader: deferred.previewText,
        productViews,
        cartView,
        shopHref: shopUrl || undefined,
        unsubHref: "#unsubscribe",
      }),
    [deferred, businessName, productViews, cartView, shopUrl],
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">Preview</p>
        <div className="flex rounded-lg border border-[var(--line)] text-xs font-medium">
          <button type="button" className={`px-2.5 py-1.5 ${mode === "desktop" ? "bg-[var(--wash)]" : ""}`} onClick={() => setMode("desktop")}>
            Desktop
          </button>
          <button type="button" className={`px-2.5 py-1.5 ${mode === "mobile" ? "bg-[var(--wash)]" : ""}`} onClick={() => setMode("mobile")}>
            Mobile
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-[var(--line)] bg-[#e8e8e8] p-3">
        <div className="mb-3 rounded-lg border border-[var(--line)] bg-white px-3 py-2.5 text-sm shadow-sm">
          <p className="truncate font-semibold">{deferred.subject.trim() || "Subject"}</p>
          <p className="truncate text-xs text-[var(--muted)]">
            {deferred.previewText.trim() || "Preview text appears here"}
          </p>
        </div>
        <div
          className={`mx-auto overflow-hidden rounded-lg border border-[var(--line)] bg-white shadow-sm ${
            mode === "mobile" ? "max-w-[360px]" : "max-w-[600px]"
          }`}
        >
          <iframe
            title="Email preview"
            sandbox=""
            srcDoc={html}
            className="h-[520px] w-full border-0 bg-white"
          />
        </div>
      </div>
    </div>
  );
}
