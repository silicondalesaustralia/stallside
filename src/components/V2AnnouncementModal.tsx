"use client";

import { useEffect, useId, useRef } from "react";
import { V2_SECTIONS, V2_SKOOL_HIGHLIGHTS } from "@/lib/v2-coming-soon";

type V2AnnouncementModalProps = {
  open: boolean;
  onClose: () => void;
};

export default function V2AnnouncementModal({
  open,
  onClose,
}: V2AnnouncementModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 m-auto max-h-[min(88vh,820px)] w-[min(100%-2rem,58rem)] overflow-y-auto rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--panel)] p-0 text-[var(--ink)] shadow-2xl backdrop:bg-black/50"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
    >
      <div className="p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4 border-b border-[var(--line)] pb-5">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--marigold)]/20 px-2.5 py-0.5 text-xs font-semibold text-[var(--field)]">
              Version 2 · Coming Soon
            </span>
            <h2
              id={titleId}
              className="mt-2 font-display text-2xl font-bold tracking-tight text-[var(--field)] sm:text-3xl"
            >
              Everything coming in Vendl V2
            </h2>
            <p className="mt-1.5 text-sm text-[var(--muted)]">
              A major upgrade to Vendl with new tools for your website, social
              marketing, production costing, operations, and our maker community.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-full p-2 text-[var(--muted)] transition hover:bg-black/5 hover:text-[var(--field)]"
          >
            <svg
              aria-hidden
              viewBox="0 0 20 20"
              fill="none"
              className="size-5"
            >
              <path
                d="M5 5l10 10M15 5L5 15"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {V2_SECTIONS.map((section) => (
            <section
              key={section.heading}
              className="rounded-2xl border border-[var(--line)] bg-[var(--wash)]/60 p-4 sm:p-5"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--leaf)]">
                {section.tag}
              </p>
              <h3 className="mt-1 font-display text-lg font-bold text-[var(--field)]">
                {section.heading}
              </h3>
              <ul className="mt-3 space-y-2 text-sm text-[var(--ink)]">
                {section.items.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <span
                      aria-hidden
                      className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[var(--leaf)]"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <section className="mt-5 rounded-2xl bg-[var(--field)] p-5 text-[var(--ink-on-dark)] sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold text-[var(--marigold)]">
                Included with Free &amp; Pro
              </p>
              <h3 className="mt-1 font-display text-xl font-bold text-white">
                The Vendl Skool Community
              </h3>
              <ul className="mt-2.5 space-y-1.5 text-sm text-[var(--ink-on-dark)]/90">
                {V2_SKOOL_HIGHLIGHTS.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <span
                      aria-hidden
                      className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[var(--marigold)]"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </div>
    </dialog>
  );
}
