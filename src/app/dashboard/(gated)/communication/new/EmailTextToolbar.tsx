"use client";

import { useEffect, useRef } from "react";

const btn =
  "rounded border border-[var(--line)] bg-white px-2 py-1 text-xs font-medium hover:bg-[var(--wash)]";

/** Simple contentEditable text block with bold / link / list. */
export default function EmailTextToolbar({
  html,
  onChange,
}: {
  html: string;
  onChange: (html: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const seeded = useRef(false);

  useEffect(() => {
    if (!ref.current || seeded.current) return;
    seeded.current = true;
    ref.current.innerHTML = html || "<p></p>";
  }, [html]);

  function sync() {
    if (!ref.current) return;
    onChange(ref.current.innerHTML.slice(0, 8000));
  }

  function run(cmd: string, value?: string) {
    ref.current?.focus();
    document.execCommand(cmd, false, value);
    sync();
  }

  function link() {
    const raw = window.prompt("Link URL (https://…)");
    if (!raw) return;
    const url = raw.trim();
    if (!/^https?:\/\//i.test(url) && !/^mailto:/i.test(url)) {
      window.alert("Use https:// or mailto:");
      return;
    }
    run("createLink", url);
  }

  return (
    <div className="space-y-1.5 text-sm">
      <span className="font-medium">Message</span>
      <div className="flex flex-wrap gap-1">
        <button type="button" className={btn} onClick={() => run("bold")}>
          Bold
        </button>
        <button type="button" className={btn} onClick={() => run("italic")}>
          Italic
        </button>
        <button type="button" className={btn} onClick={link}>
          Link
        </button>
        <button type="button" className={btn} onClick={() => run("insertUnorderedList")}>
          List
        </button>
      </div>
      <div
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline
        aria-label="Message"
        onInput={sync}
        onBlur={sync}
        className="min-h-[100px] rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm leading-relaxed outline-none focus:ring-2 focus:ring-[var(--leaf)]/30"
      />
    </div>
  );
}
