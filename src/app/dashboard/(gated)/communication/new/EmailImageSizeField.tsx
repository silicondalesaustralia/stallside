"use client";

import type { ImageSize } from "@/lib/communication/email-document";

const field =
  "mt-1 w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm";

const LABELS: Record<ImageSize, string> = {
  sm: "Small",
  md: "Medium",
  lg: "Large",
  full: "Full width",
};

/** Width preset for image / logo / hero media. */
export default function EmailImageSizeField({
  value,
  onChange,
  label = "Image size",
}: {
  value: ImageSize | undefined;
  onChange: (size: ImageSize) => void;
  label?: string;
}) {
  return (
    <label className="block text-sm">
      {label}
      <select
        className={field}
        value={value ?? "full"}
        onChange={(e) => onChange(e.target.value as ImageSize)}
      >
        {(Object.keys(LABELS) as ImageSize[]).map((k) => (
          <option key={k} value={k}>
            {LABELS[k]}
          </option>
        ))}
      </select>
    </label>
  );
}
