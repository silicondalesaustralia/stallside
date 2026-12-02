"use client";

import { UPSELL_LAYOUTS } from "@/lib/storefront/site-style";
import { useStudioEditorChrome } from "./StudioEditorContext";
import SiteStyleSelect from "./SiteStyleSelect";

const LAYOUTS = { row: "Photo beside copy", stack: "Photo above copy" } as const;

/** Cart upsell card look: image, strikethrough, sale badge, layout. */
export default function CartUpsellSettings({ divided = true }: { divided?: boolean }) {
  const { siteStyle = {}, setSiteStyleField } = useStudioEditorChrome();
  const set = setSiteStyleField ?? (() => undefined);

  return (
    <div className={divided ? "mt-6 space-y-3 border-t border-[var(--line)] pt-4" : "space-y-3"}>
      <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">Cart upsell</p>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={siteStyle.upsellShowImage !== false}
          onChange={(e) => set("upsellShowImage", e.target.checked ? undefined : false)}
        />
        Show product photo
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={siteStyle.upsellShowStrike !== false}
          onChange={(e) => set("upsellShowStrike", e.target.checked ? undefined : false)}
        />
        Show struck-through list price
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={siteStyle.upsellShowBadge !== false}
          onChange={(e) => set("upsellShowBadge", e.target.checked ? undefined : false)}
        />
        Show sale badge on discounted price
      </label>
      <SiteStyleSelect
        id="upsell-layout"
        label="Layout"
        options={UPSELL_LAYOUTS}
        labels={LAYOUTS}
        value={siteStyle.upsellLayout}
        onChange={(v) => set("upsellLayout", v)}
        defaultLabel="Photo beside copy"
      />
      <p className="text-xs text-[var(--muted)]">
        Headline and button wording are edited on the cart preview. Which product is offered is set under Upsells
        &amp; offers. Sale badge colours come from Site Wide → Shop.
      </p>
    </div>
  );
}
