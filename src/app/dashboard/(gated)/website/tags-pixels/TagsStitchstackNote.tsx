import { STITCHSTACK_APP_URL, STITCHSTACK_ANALYTICS_HANDOFF_PATH } from "@/lib/stitchstack-constants";

/** Explains Tags & Pixels vs Stitchstack for analytics / GA4 / GSC. */
export default function TagsStitchstackNote() {
  return (
    <aside className="rounded-xl border border-teal-600/25 bg-teal-50 px-4 py-3 text-sm text-[var(--field)]">
      <p>
        Add{" "}
        <span className="font-semibold">Google Analytics 4</span> and{" "}
        <span className="font-semibold">Search Console</span> here on this page, or connect them
        inside{" "}
        <a
          href={STITCHSTACK_APP_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-teal-800 underline hover:text-teal-700"
        >
          Stitchstack.app
        </a>{" "}
        after you install the{" "}
        <a
          href={STITCHSTACK_ANALYTICS_HANDOFF_PATH}
          className="font-semibold text-teal-800 underline hover:text-teal-700"
        >
          Stitchstack Analytics
        </a>{" "}
        pixel. Use one path or the other for each tool — don’t double-install the same tag.
      </p>
      <p className="mt-2">
        This page also covers other platform pixels and tags (Meta, TikTok, ads tags, Bing/Meta/Pinterest
        verification, and similar).
      </p>
    </aside>
  );
}
