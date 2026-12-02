"use client";

import { useRef, useState, useTransition } from "react";
import { uploadEmailImage } from "../email-image-actions";
import { prepareHeroImage } from "./prepareHeroImage";

type Props = {
  label: string;
  value: string;
  onChange: (url: string) => void;
  /** When true, crop/resize to 1200×600 before upload. */
  hero?: boolean;
  hint?: string;
};

export default function EmailImageField({ label, value, onChange, hero, hint }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    start(async () => {
      try {
        const prepared = hero ? await prepareHeroImage(file) : file;
        const fd = new FormData();
        fd.set("image", prepared);
        const result = await uploadEmailImage(fd);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        onChange(result.url);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Upload failed.");
      }
    });
  }

  return (
    <div className="space-y-1.5 text-sm">
      <span className="font-medium">{label}</span>
      {hint ? <p className="text-xs text-[var(--muted)]">{hint}</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={pending}
          className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-xs font-semibold disabled:opacity-60"
          onClick={() => inputRef.current?.click()}
        >
          {pending ? "Uploading…" : "Upload image"}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            onFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="" className="h-12 w-20 rounded object-cover" />
        ) : null}
      </div>
      <input
        className="w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm"
        value={value}
        placeholder="https://… or upload"
        onChange={(e) => onChange(e.target.value)}
      />
      {error ? <p className="text-xs text-[var(--warn)]">{error}</p> : null}
    </div>
  );
}
