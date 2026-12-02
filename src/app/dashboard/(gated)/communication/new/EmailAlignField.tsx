"use client";

import type { TextAlign } from "@/lib/communication/email-document";

const field =
  "mt-1 w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm";

/** Left / center / right for text-bearing email blocks. */
export default function EmailAlignField({
  value,
  onChange,
}: {
  value: TextAlign | undefined;
  onChange: (align: TextAlign) => void;
}) {
  return (
    <label className="block text-sm">
      Align
      <select
        className={field}
        value={value ?? "left"}
        onChange={(e) => onChange(e.target.value as TextAlign)}
      >
        <option value="left">Left</option>
        <option value="center">Center</option>
        <option value="right">Right</option>
      </select>
    </label>
  );
}
