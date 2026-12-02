"use client";

import { useDeferredValue, useState } from "react";
import {
  buildCampaignPreviewHtml,
  type CampaignPreviewInput,
} from "@/lib/communication/preview-html";

type Props = CampaignPreviewInput;

/** Live inbox + email body preview for the compose screen. */
export default function CommunicationEmailPreview(props: Props) {
  const deferred = useDeferredValue(props);
  const [mode, setMode] = useState<"desktop" | "mobile">("desktop");
  const html = buildCampaignPreviewHtml(deferred);
  const subject = deferred.subject.trim() || "Subject";
  const snippet = deferred.previewText.trim() || "Preview text appears here";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">Preview</p>
        <div className="flex rounded-lg border border-[var(--line)] text-xs font-medium">
          <button
            type="button"
            className={`px-2.5 py-1.5 ${mode === "desktop" ? "bg-[var(--wash)]" : ""}`}
            onClick={() => setMode("desktop")}
          >
            Desktop
          </button>
          <button
            type="button"
            className={`px-2.5 py-1.5 ${mode === "mobile" ? "bg-[var(--wash)]" : ""}`}
            onClick={() => setMode("mobile")}
          >
            Mobile
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-[var(--line)] bg-[#f4f4f5] p-3">
        <div className="mb-3 rounded-lg border border-[var(--line)] bg-white px-3 py-2.5 text-sm shadow-sm">
          <p className="truncate font-semibold text-[var(--ink)]">{subject}</p>
          <p className="truncate text-xs text-[var(--muted)]">{snippet}</p>
          <p className="mt-1 truncate text-xs text-[var(--muted)]">
            From: {deferred.businessName || "Your business"}
          </p>
        </div>

        <div
          className={`mx-auto overflow-hidden rounded-lg border border-[var(--line)] bg-white shadow-sm transition-[max-width] ${
            mode === "mobile" ? "max-w-[360px]" : "max-w-full"
          }`}
        >
          <div
            className="min-h-[280px] p-5 text-sm [&_a]:text-[var(--leaf-dark)] [&_a]:underline [&_p]:my-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        </div>
      </div>
    </div>
  );
}
