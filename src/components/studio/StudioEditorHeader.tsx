"use client";

import Link from "next/link";
import { useEditor } from "@craftjs/core";
import { STUDIO_TEMPLATES } from "@/lib/studio/templates";
import { useStudioEditorChrome } from "./StudioEditorContext";
import StudioPageSelector from "./StudioPageSelector";
import StudioSiteStatus from "./StudioSiteStatus";
import SiteWideEditsButton from "./SiteWideEditsButton";
import { useStickyToolbarHeight } from "./useStickyToolbarHeight";
import { editorPageUrl } from "@/lib/studio/editor-page-url";

const VIEWPORTS = [
  { label: "Desktop", width: 1280 },
  { label: "Tablet", width: 768 },
  { label: "Mobile", width: 375 },
] as const;

export default function StudioEditorHeader() {
  const {
    viewportWidth,
    setViewportWidth,
    previewUrl,
    viewPreviewUrl,
    isPublished,
    liveUrl,
    dirty,
    saveStatus,
    onSave,
    onPublish,
    pending,
    templateId,
    surface,
  } = useStudioEditorChrome();

  const { actions, canUndo, canRedo } = useEditor((_, query) => ({
    canUndo: query.history.canUndo(),
    canRedo: query.history.canRedo(),
  }));

  const headerRef = useStickyToolbarHeight();
  const templateLabel = templateId ? STUDIO_TEMPLATES[templateId].label : "Template";
  const onStorefront = surface === "storefront-preview";
  const viewHref = viewPreviewUrl ?? previewUrl;
  const pageUrl = onStorefront ? editorPageUrl({ isPublished, liveUrl, viewPreviewUrl: viewHref }) : previewUrl;

  return (
    <header
      ref={headerRef}
      className="vendl-studio-editor__toolbar flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] bg-white px-4 py-2.5"
    >
      <div className="flex flex-wrap items-center gap-2">
        {onStorefront ? (
          <>
            <span className="rounded-full bg-[var(--field)] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white">
              Editing draft
            </span>
            <StudioPageSelector />
          </>
        ) : (
          <span className="text-sm font-semibold text-[var(--field)]">Home</span>
        )}
        <Link
          href="/dashboard/website/studio/templates"
          className="rounded-lg border border-[var(--line)] px-2.5 py-1 text-xs font-semibold text-[var(--field)]"
        >
          {templateLabel}
        </Link>
        <SiteWideEditsButton />
        <div className="flex rounded-lg border border-[var(--line)] bg-[#fafaf9] p-0.5">
          {VIEWPORTS.map((vp) => (
            <button
              key={vp.label}
              type="button"
              onClick={() => setViewportWidth(vp.width)}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                viewportWidth === vp.width
                  ? "bg-white text-[var(--field)] shadow-sm"
                  : "text-[var(--muted)]"
              }`}
            >
              {vp.label}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {pending || dirty || saveStatus === "saving" || saveStatus === "saved" ? (
          <span role="status" className="text-xs text-[var(--muted)]">
            {pending || saveStatus === "saving"
              ? "Saving…"
              : saveStatus === "saved" && !dirty
                ? "Draft saved"
                : "Unsaved changes"}
          </span>
        ) : null}
        <button type="button" disabled={!canUndo} onClick={() => actions.history.undo()} className="rounded-lg border border-[var(--line)] px-2 py-1 text-xs font-semibold disabled:opacity-40">
          Undo
        </button>
        <button type="button" disabled={!canRedo} onClick={() => actions.history.redo()} className="rounded-lg border border-[var(--line)] px-2 py-1 text-xs font-semibold disabled:opacity-40">
          Redo
        </button>
        {onStorefront ? (
          <>
            <StudioSiteStatus />
            <Link
              href="/dashboard/website/web-studio?tab=details"
              className="rounded-lg border border-[var(--line)] px-3 py-1.5 text-sm font-semibold"
            >
              Web Studio
            </Link>
            <Link
              href={viewHref}
              className="rounded-lg border border-[var(--line)] px-3 py-1.5 text-sm font-semibold"
            >
              Done
            </Link>
          </>
        ) : null}
        <button
          type="button"
          disabled={pending}
          onClick={onSave}
          className={`rounded-lg border px-3 py-1.5 text-sm font-semibold disabled:opacity-60 ${
            dirty
              ? "border-[var(--leaf)] bg-[var(--leaf)] text-white"
              : "border-[var(--line)] bg-white text-[var(--field)]"
          }`}
          title={dirty ? "Save your changes to the draft" : "Your draft is saved. Click to save again."}
        >
          {pending ? "Saving…" : dirty ? "Save draft" : "Saved ✓"}
        </button>
        <button type="button" disabled={pending} onClick={onPublish} className="rounded-lg bg-[var(--field)] px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
          {isPublished ? "Update published" : "Publish"}
        </button>
        <a
          href={pageUrl}
          target="_blank"
          rel="noreferrer"
          title={isPublished ? "Open the live version of this page in a new tab" : "Open the draft of this page in a new tab"}
          className="rounded-lg border border-[var(--line)] px-3 py-1.5 text-sm font-semibold text-[var(--field)]"
        >
          Open page ↗
        </a>
      </div>
    </header>
  );
}
