"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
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
  attribution?: string | null;
  idempotencyKey?: string | null;
};

function hrefFor(opts: {
  q: string;
  purpose: string;
  mode: string;
  page: number;
}) {
  const params = new URLSearchParams();
  params.set("tab", "sms");
  params.set("sms", "history");
  if (opts.q.trim()) params.set("hq", opts.q.trim());
  if (opts.purpose !== "all") params.set("hpurpose", opts.purpose);
  if (opts.mode !== "all") params.set("hmode", opts.mode);
  if (opts.page > 1) params.set("hpage", String(opts.page));
  return `/dashboard/communication?${params.toString()}`;
}

export default function SmsHistoryPanel({
  messages,
  total,
  page,
  pageCount,
  query,
  purpose,
  mode,
}: {
  messages: SmsHistoryRow[];
  total: number;
  page: number;
  pageCount: number;
  query: string;
  purpose: "all" | "MARKETING" | "TRANSACTIONAL";
  mode: "all" | "practice" | "test" | "live";
}) {
  const router = useRouter();
  const [draft, setDraft] = useState(query);
  const [openId, setOpenId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex flex-col gap-6">
      <section className="dash-card flex flex-col gap-4 px-5 py-6">
        <div>
          <h2 className="text-lg font-semibold">History</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Practice, controlled test, and live texts for this business. Practice rows never
            reached a phone.
          </p>
        </div>
        <form
          className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            startTransition(() => {
              router.push(
                hrefFor({
                  q: String(fd.get("q") ?? ""),
                  purpose: String(fd.get("purpose") ?? "all"),
                  mode: String(fd.get("mode") ?? "all"),
                  page: 1,
                }),
              );
            });
          }}
        >
          <label className="flex min-w-[12rem] flex-1 flex-col gap-1 text-sm">
            <span className="font-medium">Search</span>
            <input
              name="q"
              type="search"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Name, phone, or message"
              className="rounded-md border border-[var(--line)] bg-white px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Type</span>
            <select
              name="purpose"
              defaultValue={purpose}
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
              name="mode"
              defaultValue={mode}
              className="rounded-md border border-[var(--line)] bg-white px-3 py-2"
            >
              <option value="all">All</option>
              <option value="practice">Practice</option>
              <option value="test">Controlled test</option>
              <option value="live">Live</option>
            </select>
          </label>
          <button
            type="submit"
            disabled={pending}
            className="rounded-md border border-[var(--line)] bg-white px-4 py-2 text-sm font-medium hover:bg-[var(--wash)] disabled:opacity-50"
          >
            {pending ? "Searching…" : "Apply"}
          </button>
        </form>
      </section>

      <section className="dash-card overflow-hidden">
        {messages.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-[var(--muted)]">
            {total === 0 && !query && purpose === "all" && mode === "all"
              ? "No SMS history yet. Create a practice message to see it here."
              : "No messages match these filters."}
          </div>
        ) : (
          <ul className="divide-y divide-[var(--line)]">
            {messages.map((m) => {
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
                        <SmsStatusChip
                          provider={m.provider}
                          status={m.status}
                          attribution={m.attribution}
                          idempotencyKey={m.idempotencyKey}
                        />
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
                        {m.segmentCount} SMS credit{m.segmentCount === 1 ? "" : "s"}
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
                          <dt className="text-xs text-[var(--muted)]">Credits</dt>
                          <dd>{m.segmentCount}</dd>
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
            {total} message{total === 1 ? "" : "s"}
            {pending ? " · updating…" : ""}
          </p>
          <div className="flex items-center gap-2">
            <Link
              href={hrefFor({ q: query, purpose, mode, page: Math.max(1, page - 1) })}
              className={`rounded-md border border-[var(--line)] px-3 py-1.5 ${
                page <= 1 ? "pointer-events-none opacity-40" : "hover:bg-[var(--wash)]"
              }`}
            >
              Previous
            </Link>
            <span className="text-xs text-[var(--muted)]">
              Page {page} / {pageCount}
            </span>
            <Link
              href={hrefFor({
                q: query,
                purpose,
                mode,
                page: Math.min(pageCount, page + 1),
              })}
              className={`rounded-md border border-[var(--line)] px-3 py-1.5 ${
                page >= pageCount
                  ? "pointer-events-none opacity-40"
                  : "hover:bg-[var(--wash)]"
              }`}
            >
              Next
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
