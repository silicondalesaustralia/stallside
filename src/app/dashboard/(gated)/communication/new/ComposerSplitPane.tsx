"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

const STORAGE_KEY = "communication-composer-preview-pct";
const MIN_EDITOR = 320;
const MIN_PREVIEW = 280;
const DEFAULT_PREVIEW_PCT = 38;

function readStoredPct(): number {
  if (typeof window === "undefined") return DEFAULT_PREVIEW_PCT;
  const raw = window.localStorage.getItem(STORAGE_KEY);
  const n = raw ? Number(raw) : NaN;
  return Number.isFinite(n) && n >= 22 && n <= 65 ? n : DEFAULT_PREVIEW_PCT;
}

/** Editor + preview; on wide screens a drag handle resizes the preview column. */
export default function ComposerSplitPane({
  editor,
  preview,
}: {
  editor: ReactNode;
  preview: ReactNode;
}) {
  const shellRef = useRef<HTMLDivElement>(null);
  const [previewPct, setPreviewPct] = useState(DEFAULT_PREVIEW_PCT);
  const [dragging, setDragging] = useState(false);
  const [wide, setWide] = useState(false);

  useEffect(() => {
    setPreviewPct(readStoredPct());
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => setWide(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const persist = useCallback((pct: number) => {
    window.localStorage.setItem(STORAGE_KEY, String(Math.round(pct * 10) / 10));
  }, []);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      const shell = shellRef.current;
      if (!shell) return;
      const startX = e.clientX;
      const startPct = previewPct;
      const width = shell.getBoundingClientRect().width;
      setDragging(true);
      e.currentTarget.setPointerCapture(e.pointerId);

      function onMove(ev: PointerEvent) {
        if (!width) return;
        const deltaPct = ((startX - ev.clientX) / width) * 100;
        let next = Math.min(65, Math.max(22, startPct + deltaPct));
        const previewPx = (next / 100) * width;
        const editorPx = width - previewPx - 12;
        if (previewPx < MIN_PREVIEW) next = (MIN_PREVIEW / width) * 100;
        if (editorPx < MIN_EDITOR) next = ((width - MIN_EDITOR - 12) / width) * 100;
        setPreviewPct(Math.min(65, Math.max(22, next)));
      }

      function onUp() {
        setDragging(false);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        setPreviewPct((pct) => {
          persist(pct);
          return pct;
        });
      }

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [persist, previewPct],
  );

  return (
    <div
      ref={shellRef}
      className={`flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-0 ${dragging ? "select-none" : ""}`}
    >
      <div className="min-w-0 flex-1" style={wide ? { width: `${100 - previewPct}%`, flex: "none" } : undefined}>
        {editor}
      </div>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize preview"
        aria-valuenow={Math.round(previewPct)}
        tabIndex={0}
        onPointerDown={onPointerDown}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") {
            setPreviewPct((p) => {
              const next = Math.min(65, p + 2);
              persist(next);
              return next;
            });
          }
          if (e.key === "ArrowRight") {
            setPreviewPct((p) => {
              const next = Math.max(22, p - 2);
              persist(next);
              return next;
            });
          }
        }}
        className={`relative hidden w-3 shrink-0 cursor-col-resize touch-none rounded lg:block ${
          dragging ? "bg-[var(--leaf)]/25" : "hover:bg-[var(--wash)]"
        }`}
        style={{ alignSelf: "stretch", minHeight: "12rem" }}
      >
        <span
          aria-hidden
          className="absolute inset-y-10 left-1/2 w-1 -translate-x-1/2 rounded-full bg-[var(--line)]"
        />
      </div>
      <aside
        className="w-full shrink-0 lg:sticky lg:top-4"
        style={wide ? { width: `${previewPct}%` } : undefined}
      >
        {preview}
      </aside>
    </div>
  );
}
