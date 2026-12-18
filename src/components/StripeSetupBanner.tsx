"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { StripeSetupBanner as BannerData } from "@/lib/load-stripe-setup-banner";

const storageKey = (ownerId: string) =>
  `vendl:payments-setup-banner-dismissed:${ownerId}`;

export default function StripeSetupBanner({
  banner,
  ownerId,
}: {
  banner: BannerData;
  ownerId: string;
}) {
  const urgent = banner.mode === "restricted";
  const [open, setOpen] = useState(true);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (urgent) {
      setReady(true);
      return;
    }
    try {
      setOpen(localStorage.getItem(storageKey(ownerId)) !== "1");
    } catch {
      setOpen(true);
    }
    setReady(true);
  }, [ownerId, urgent]);

  function dismiss() {
    setOpen(false);
    try {
      localStorage.setItem(storageKey(ownerId), "1");
    } catch {
      /* ignore quota / private mode */
    }
  }

  function reopen() {
    setOpen(true);
    try {
      localStorage.removeItem(storageKey(ownerId));
    } catch {
      /* ignore */
    }
  }

  if (!ready) return null;

  if (!urgent && !open) {
    return (
      <div className="mb-4 flex justify-end print:hidden">
        <button
          type="button"
          onClick={reopen}
          className="rounded-full bg-[var(--leaf)] px-4 py-2 text-sm font-bold text-white shadow-[0_2px_12px_-4px_rgb(23_54_31_/_0.35)] transition hover:brightness-95"
        >
          Enable Payments For Customers
        </button>
      </div>
    );
  }

  return (
    <div
      className={`mb-4 rounded-[var(--radius-card)] border p-4 print:hidden ${
        urgent
          ? "border-amber-300 bg-amber-50"
          : "border-[var(--line)] bg-[var(--panel)]"
      }`}
    >
      <div className="mb-2 flex items-center justify-between gap-3">
        <p
          className={`text-[11px] font-bold uppercase tracking-[0.14em] ${
            urgent ? "text-amber-900" : "text-[var(--muted)]"
          }`}
        >
          {urgent ? "Action required" : "Optional setup"}
        </p>
        {!urgent ? (
          <button
            type="button"
            onClick={dismiss}
            aria-label="Close payments setup"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--wash)] text-[var(--ink)] transition hover:border-[var(--ink)]/25 hover:bg-[var(--panel)]"
          >
            <X className="size-4" aria-hidden strokeWidth={2.5} />
          </button>
        ) : null}
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2
            className={`font-[family-name:var(--font-display)] text-lg font-bold ${
              urgent ? "text-amber-950" : "text-[var(--ink)]"
            }`}
          >
            {banner.title}
          </h2>
          <p
            className={`mt-1 text-sm ${
              urgent ? "text-amber-950/85" : "text-[var(--muted)]"
            }`}
          >
            {banner.body}
          </p>
          <p
            className={`mt-3 text-sm font-semibold ${
              urgent ? "text-amber-950" : "text-[var(--ink)]"
            }`}
          >
            {banner.mode === "restricted" ? "Still needed:" : "Steps:"}
          </p>
          <ul
            className={`mt-1 list-inside list-disc text-sm ${
              urgent ? "text-amber-950/90" : "text-[var(--muted)]"
            }`}
          >
            {banner.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ul>
          {banner.helpHref ? (
            <Link
              href={banner.helpHref}
              className="mt-3 inline-block text-sm font-semibold text-[var(--leaf-dark)] underline"
            >
              Which is right for my business?
            </Link>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 sm:flex-col sm:items-stretch">
          {banner.ctas.map((cta) => (
            <Link
              key={cta.href}
              href={cta.href}
              className="inline-flex justify-center rounded-full bg-[var(--marigold)] px-5 py-2.5 text-sm font-bold text-[var(--field)] shadow-[0_2px_12px_-4px_rgb(23_54_31_/_0.35)] transition hover:brightness-95"
            >
              {cta.label}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
