"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  bulkDeleteProducts,
  bulkPublishProducts,
  bulkUnpublishProducts,
} from "./product-bulk-actions";

type Props = {
  selectedIds: string[];
  allIds: string[];
  onSelectAll: () => void;
  onClear: () => void;
};

const BTN =
  "rounded-full border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--wash)] disabled:opacity-50";
const DANGER =
  "rounded-full border border-[var(--gone)]/30 bg-[var(--gone)]/10 px-3 py-1.5 text-xs font-semibold text-[var(--gone)] hover:bg-[var(--gone)]/15 disabled:opacity-50";

export default function ProductsBulkBar({
  selectedIds,
  allIds,
  onSelectAll,
  onClear,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const selected = selectedIds.length;
  const allSelected = selected > 0 && selected === allIds.length;

  function run(
    action: (ids: string[]) => Promise<{ ok: true; message: string } | { error: string }>,
    confirm?: string,
  ) {
    if (selected === 0) return;
    if (confirm && !window.confirm(confirm)) return;
    setMessage(null);
    setError(null);
    startTransition(async () => {
      const result = await action(selectedIds);
      if ("error" in result) {
        setError(result.error);
        return;
      }
      setMessage(result.message);
      onClear();
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--wash)]/50 px-3 py-2">
        <label className="flex items-center gap-2 text-sm font-medium text-[var(--ink)]">
          <input
            type="checkbox"
            className="size-4"
            checked={allSelected}
            ref={(el) => {
              if (el) el.indeterminate = selected > 0 && !allSelected;
            }}
            onChange={() => (allSelected ? onClear() : onSelectAll())}
          />
          {selected === 0
            ? `Select all (${allIds.length})`
            : `${selected} selected`}
        </label>
        {selected > 0 ? (
          <>
            <button type="button" disabled={pending} className={BTN} onClick={onClear}>
              Clear
            </button>
            <button
              type="button"
              disabled={pending}
              className={BTN}
              onClick={() => run(bulkUnpublishProducts)}
            >
              Unpublish
            </button>
            <button
              type="button"
              disabled={pending}
              className={BTN}
              onClick={() => run(bulkPublishProducts)}
            >
              Publish
            </button>
            <button
              type="button"
              disabled={pending}
              className={DANGER}
              onClick={() =>
                run(
                  bulkDeleteProducts,
                  `Delete ${selected} product${selected === 1 ? "" : "s"}? Products with orders are unpublished instead.`,
                )
              }
            >
              Delete
            </button>
          </>
        ) : null}
      </div>
      {message ? <p className="text-xs text-[var(--leaf-dark)]">{message}</p> : null}
      {error ? <p className="text-xs text-[var(--gone)]">{error}</p> : null}
    </div>
  );
}
