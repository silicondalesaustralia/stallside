"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  name?: string;
  maxLength?: number;
  defaultValue?: string;
};

export default function CommunicationRichTextEditor({
  name = "body",
  maxLength = 8000,
  defaultValue = "",
}: Props) {
  const editorRef = useRef<HTMLDivElement>(null);
  const [html, setHtml] = useState(defaultValue);
  const seeded = useRef(false);

  useEffect(() => {
    if (seeded.current || !editorRef.current) return;
    seeded.current = true;
    if (defaultValue) editorRef.current.innerHTML = defaultValue;
  }, [defaultValue]);

  function sync() {
    const el = editorRef.current;
    if (!el) return;
    const next = el.innerHTML.slice(0, maxLength);
    if (next !== el.innerHTML) el.innerHTML = next;
    setHtml(next);
  }

  function run(command: string, value?: string) {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    sync();
  }

  function addLink() {
    const raw = window.prompt("Link URL (https://…)");
    if (!raw) return;
    const url = raw.trim();
    if (!/^https?:\/\//i.test(url) && !/^mailto:/i.test(url)) {
      window.alert("Use an https:// or mailto: link.");
      return;
    }
    run("createLink", url);
  }

  /** Apply template body from outside (template picker). */
  function applyHtml(next: string) {
    if (!editorRef.current) return;
    editorRef.current.innerHTML = next.slice(0, maxLength);
    setHtml(editorRef.current.innerHTML);
  }

  // Expose apply via custom event so templates can fill the editor without lifting state.
  useEffect(() => {
    function onFill(e: Event) {
      const detail = (e as CustomEvent<string>).detail;
      if (typeof detail === "string") applyHtml(detail);
    }
    window.addEventListener("communication-fill-body", onFill);
    return () => window.removeEventListener("communication-fill-body", onFill);
  });

  const btn =
    "rounded border border-[var(--line)] bg-white px-2.5 py-1 text-sm font-medium hover:bg-[var(--wash)]";

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">Message</span>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={btn} onClick={() => run("bold")}>
          Bold
        </button>
        <button type="button" className={btn} onClick={() => run("italic")}>
          Italic
        </button>
        <button type="button" className={btn} onClick={() => run("underline")}>
          Underline
        </button>
        <button type="button" className={btn} onClick={addLink}>
          Link
        </button>
        <button type="button" className={btn} onClick={() => run("insertUnorderedList")}>
          List
        </button>
        <button type="button" className={btn} onClick={() => run("removeFormat")}>
          Clear style
        </button>
      </div>
      <div
        ref={editorRef}
        role="textbox"
        aria-multiline
        aria-label="Message"
        contentEditable
        suppressContentEditableWarning
        onInput={sync}
        onBlur={sync}
        className="min-h-[10rem] rounded-lg border border-[var(--line)] bg-white px-3 py-2.5 text-sm leading-relaxed outline-none focus:ring-2 focus:ring-[var(--leaf)]/30 [&_a]:text-[var(--leaf-dark)] [&_a]:underline"
      />
      <input type="hidden" name={name} value={html} />
      <p className="text-xs text-[var(--muted)]">
        Bold, italic, underline, links, and lists. Button below is optional.
      </p>
    </div>
  );
}
