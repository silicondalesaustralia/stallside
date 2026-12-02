import type { PublicProductCard } from "@/lib/public-product";
import { formatMoney } from "@/lib/public-product";
import SectionCopy from "@/components/studio/SectionCopy";
import CartTotalBar from "@/app/s/[standSlug]/CartTotalBar";
import CartEmptyView from "@/app/s/[standSlug]/CartEmptyView";
import CheckoutCopyPreview from "./CheckoutCopyPreview";
import CartUpsellPreview from "./CartUpsellPreview";
import DiscountCtaPreview from "./DiscountCtaPreview";
import { parseCartBlockLayout, type CartLayoutBlock } from "@/lib/studio/cart-blocks";
import type { SiteStyle } from "@/lib/storefront/site-style";

const caption = "mt-8 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]";

/** Builder view of the cart: sample lines plus every state the shopper can see, all editable. */
export default function CartBlockPreview({
  products,
  currency,
  shopHref,
  siteStyle = {},
}: {
  products: PublicProductCard[];
  currency: string;
  shopHref: string;
  siteStyle?: SiteStyle;
}) {
  const sample = products.slice(0, 2);
  const total = sample.reduce((sum, p) => sum + p.priceCents, 0);
  const upsellSample = products[2] ?? products[0] ?? null;
  const layout = parseCartBlockLayout(siteStyle.cartBlockLayout);

  const lines = (
    <ul className="flex flex-col gap-3">
      {sample.length === 0 ? (
        <li className="text-[var(--muted)]">Add products to see sample cart lines here.</li>
      ) : (
        sample.map((p) => (
          <li
            key={p.id}
            data-section-card
            className="flex items-center justify-between gap-3 rounded-[var(--radius)] border border-[var(--line)] bg-[var(--panel)] px-4 py-3"
          >
            <span className="font-semibold">1 × {p.name}</span>
            <span className="tabular-nums">{formatMoney(p.priceCents, currency)}</span>
          </li>
        ))
      )}
    </ul>
  );

  function part(block: CartLayoutBlock) {
    switch (block) {
      case "lines":
        return <div key="lines">{lines}</div>;
      case "discountCta":
        return (
          <div key="discountCta">
            <p className={caption}>Automatic discount progress</p>
            <DiscountCtaPreview />
          </div>
        );
      case "upsell":
        return (
          <div key="upsell">
            <p className={caption}>Cart upsell offer</p>
            <CartUpsellPreview product={upsellSample} currency={currency} />
          </div>
        );
      case "code":
        return (
          <p key="code" className="text-sm text-[var(--muted)]">
            Discount code field shows here when codes are enabled.
          </p>
        );
      case "total":
        return (
          <CartTotalBar
            key="total"
            inline
            totalLabel={formatMoney(total, currency)}
            disabled={false}
            onContinue={() => {}}
          />
        );
    }
  }

  return (
    <div className="mt-6 flex flex-col gap-4">
      {layout.map((block) => part(block))}
      <p className={caption}>When the cart is empty</p>
      <CartEmptyView shopHref={shopHref} />
      <CheckoutCopyPreview />
      <p className={caption}>After paying cash, by bank transfer or with Square</p>
      <div data-section-card className="rounded-[var(--radius)] border border-[var(--line)] bg-[var(--panel)] p-6">
        <SectionCopy k="thanks" fallback="Thank you" as="h2" className="block text-2xl font-bold" />
        <SectionCopy k="paidCash" fallback="Cash payment confirmed. You're all set." as="p" className="mt-2 block" />
        <SectionCopy k="paidCard" fallback="Card payment confirmed. You're all set." as="p" className="mt-2 block" />
        <SectionCopy
          k="paidTransfer"
          fallback="Marked as paid. The owner will see this in their account shortly."
          as="p"
          className="mt-2 block"
        />
        <SectionCopy k="backToShop" fallback="Back to shop" as="p" className="mt-4 block font-semibold underline" />
      </div>
    </div>
  );
}
