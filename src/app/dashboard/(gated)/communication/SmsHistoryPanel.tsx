"use client";

import { useMemo, useState } from "react";
import SmsStatusChip from "./SmsStatusLabel";

export type SmsHistoryRow = {
  id: string;
  toE164: string;
  body: string;
  purpose: string;
  provider: string;
  status: string;
  segmentCount: number;
  createdAt: string;
  customerName: string | null;
  customerEmail: string | null;
};

const PAGE_SIZE = 20;

export default function SmsHistoryPanel({ messages }: { messages: SmsHistoryRow[] }) {
  const [query, setQuery] = useState("");
  const [purpose, setPurpose] = useState<"all" | "MARKETING" | "TRANSACTIONAL">("all");
  const [mode, setMode] = useState<"all" | "practice" | "live">("all");
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return messages.filter((m) => {
      if (purpose !== "all" && m.purpose !== purpose) return false;
      if (mode === "practice" && m.provider !== "DRY_RUN") return false;
      if (mode === "live" && m.provider === "DRY_RUN") return false;
      if (!q) return true;
      const hay = [m.customerName, m.customerEmail, m.toE164, m.body, m.status]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [messages, query, purpose, mode]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const slice = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  return (
    <div className="flex flex-col gap-6">
      <section className="dash-card flex flex-col gap-4 px-5 py-6">
        <div>
          <h2 className="text-lg font-semibold">History</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Practice and live texts for this business. Practice rows never reached a phone.
          </p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <label className="flex min-w-[12rem] flex-1 flex-col gap-1 text-sm">
            <span className="font-medium">Search</span>
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
              placeholder="Name, phone, or message"
              className="rounded-md border border-[var(--line)] bg-white px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Type</span>
            <select
              value={purpose}
              onChange={(e) => {
                setPurpose(e.target.value as typeof purpose);
                setPage(0);
              }}
              className="rounded-md border border-[var(--line)] bg-white px-3 py-2"
            >
              <option value="all">All</option>
              <option value="MARKETING">Marketing</option>
              <option value="TRANSACTIONAL">Order update</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Mode</span>
            <select
              value={mode}
              onChange={(e) => {
                setMode(e.target.value as typeof mode);
                setPage(0);
              }}
              className="rounded-md border border-[var(--line)] bg-white px-3 py-2"
            >
              <option value="all">All</option>
              <option value="practice">Practice</option>
              <option value="live">Live / test</option>
            </select>
          </label>
        </div>
      </section>

      <section className="dash-card overflow-hidden">
        {slice.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-[var(--muted)]">
            {messages.length === 0
              ? "No SMS history yet. Create a practice message to see it here."
              : "No messages match these filters."}
          </div>
        ) : (
          <ul className="divide-y divide-[var(--line)]">
            {slice.map((m) => {
              const open = openId === m.id;
              return (
                <li key={m.id} className="px-4 py-3 sm:px-5">
                  <button
                    type="button"
                    className="flex w-full flex-col gap-2 text-left sm:flex-row sm:items-start sm:justify-between"
                    onClick={() => setOpenId(open ? null : m.id)}
                    aria-expanded={open}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <SmsStatusChip provider={m.provider} status={m.status} />
                        <span className="text-xs text-[var(--muted)]">
                          {m.purpose === "MARKETING" ? "Marketing" : "Order update"}
                        </span>
                      </div>
                      <p className="mt-1 font-medium">
                        {m.customerName?.trim() || "Customer"}{" "}
                        <span className="font-normal text-[var(--muted)]">· {m.toE164}</span>
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-sm text-[var(--muted)]">{m.body}</p>
                    </div>
                    <div className="shrink-0 text-xs text-[var(--muted)] sm:text-right">
                      <p>
                        {m.segmentCount} credit{m.segmentCount === 1 ? "" : "s"} ·{" "}
                        {m.segmentCount} part{m.segmentCount === 1 ? "" : "s"}
                      </p>
                      <p className="mt-0.5">
                        {new Date(m.createdAt).toLocaleString("en-AU", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </p>
                    </div>
                  </button>
                  {open ? (
                    <div className="mt-3 rounded-lg bg-[var(--wash)] px-4 py-3 text-sm">
                      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                        Full message
                      </p>
                      <p className="mt-2 whitespace-pre-wrap">{m.body}</p>
                      <dl className="mt-3 grid gap-2 sm:grid-cols-2">
                        <div>
                          <dt className="text-xs text-[var(--muted)]">Recipient</dt>
                          <dd>
                            {m.customerName?.trim() || "Customer"}
                            {m.customerEmail ? ` · ${m.customerEmail}` : ""}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-[var(--muted)]">Phone</dt>
                          <dd>{m.toE164}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-[var(--muted)]">Mode</dt>
                          <dd>
                            {m.provider === "DRY_RUN"
                              ? "Practice (not delivered)"
                              : m.provider}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-[var(--muted)]">Status</dt>
                          <dd>{m.status}</dd>
                        </div>
                      </dl>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] px-4 py-3 text-sm">
          <p className="text-[var(--muted)]">
            {filtered.length} message{filtered.length === 1 ? "" : "s"}
            {filtered.length !== messages.length ? ` (filtered from ${messages.length})` : ""}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="rounded-md border border-[var(--line)] px-3 py-1.5 disabled:opacity-40"
            >
              Previous
            </button>
            <span className="text-xs text-[var(--muted)]">
              Page {safePage + 1} / {pageCount}
            </span>
            <button
              type="button"
              disabled={safePage >= pageCount - 1}
              onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
              className="rounded-md border border-[var(--line)] px-3 py-1.5 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
