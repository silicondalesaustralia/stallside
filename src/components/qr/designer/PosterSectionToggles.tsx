"use client";

import type { QrPoster } from "@/lib/qr/poster";
import type { PosterContext } from "@/lib/qr/poster-context";

type ToggleKey = "showInstructions" | "showBundles" | "showFirstOrder" | "showFreshness" | "showHowItWorks";

export default function PosterSectionToggles({
  poster,
  context,
  onChange,
}: {
  poster: QrPoster;
  context: PosterContext;
  onChange: (patch: Partial<QrPoster>) => void;
}) {
  const toggles: { key: ToggleKey; label: string; hint: string | null }[] = [
    { key: "showInstructions", label: "Sign message + instructions", hint: null },
  ];

  if (context.canShowBundles) {
    const productScoped = context.kind === "product";
    toggles.push({
      key: "showBundles",
      label: "Bundle / volume prices",
      hint: context.bundleLines.length
        ? productScoped
          ? "(this product)"
          : null
        : productScoped
          ? "(none set on this product yet)"
          : "(none set on products yet)",
    });
  }

  toggles.push({
    key: "showFirstOrder",
    label: "First-order offer",
    hint: context.firstOrderLine ? null : "(enable in business conversion settings)",
  });

  if (context.canShowFreshness) {
    const productScoped = context.kind === "product";
    toggles.push({
      key: "showFreshness",
      label: "Freshness lines",
      hint: context.freshnessLines.length
        ? productScoped
          ? "(this product)"
          : null
        : productScoped
          ? "(add a freshness note on this product)"
          : "(add freshness notes on products)",
    });
  }

  toggles.push({ key: "showHowItWorks", label: "How it works (Scan · Pick · Pay)", hint: null });

  return (
    <fieldset className="flex flex-col gap-3 rounded-lg border border-[var(--line)] p-3">
      <legend className="px-1 text-sm font-medium">Poster sections</legend>
      <p className="text-xs text-[var(--muted)]">Tick to show on the printout.</p>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={poster.showCta}
          onChange={(e) => onChange({ showCta: e.target.checked })}
          className="size-4"
        />
        Big headline
      </label>
      {poster.showCta ? (
        <label className="flex flex-col gap-1 pl-6 text-sm">
          <span className="font-medium">Headline text</span>
          <input
            maxLength={60}
            value={poster.ctaText}
            onChange={(e) => onChange({ ctaText: e.target.value })}
            className="rounded-lg border border-[var(--line)] bg-white px-3 py-2"
          />
        </label>
      ) : null}

      {toggles.map((t) => (
        <label key={t.key} className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={poster[t.key]}
            onChange={(e) => onChange({ [t.key]: e.target.checked })}
            className="size-4"
          />
          {t.label}
          {t.hint ? <span className="text-xs text-[var(--muted)]">{t.hint}</span> : null}
        </label>
      ))}
    </fieldset>
  );
}
