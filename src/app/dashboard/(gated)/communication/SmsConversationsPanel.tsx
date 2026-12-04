"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useId, useMemo, useState, useTransition } from "react";
import { analyzeSmsBody } from "@/lib/sms/segments";
import { composeFinalSmsBody } from "@/lib/sms/body";
import SmsStatusChip from "./SmsStatusLabel";
import {
  archiveSmsConversationAction,
  injectPracticeInboundAction,
  markSmsConversationReadAction,
  replySmsConversationAction,
  type ConversationReplyState,
  type PracticeInboundState,
} from "./sms-conversation-actions";

export type ConversationListRow = {
  id: string;
  peerE164: string;
  customerId: string | null;
  customerName: string | null;
  customerEmail: string | null;
  smsOptedOut: boolean;
  lastMessageAt: string;
  lastInboundAt: string | null;
  lastPreview: string | null;
  unreadCount: number;
  archivedAt: string | null;
  recentOrderId: string | null;
};

export type ConversationMessageRow = {
  id: string;
  direction: "INBOUND" | "OUTBOUND";
  body: string;
  status: string;
  purpose: string;
  provider: string;
  segmentCount: number;
  attribution: string | null;
  createdAt: string;
  isOptOutKeyword: boolean;
};

function hrefFor(opts: {
  q: string;
  archived: boolean;
  unread: boolean;
  threadId?: string | null;
}) {
  const params = new URLSearchParams();
  params.set("tab", "sms");
  params.set("sms", "conversations");
  if (opts.q.trim()) params.set("cq", opts.q.trim());
  if (opts.archived) params.set("carch", "1");
  if (opts.unread) params.set("cunread", "1");
  if (opts.threadId) params.set("cthread", opts.threadId);
  return `/dashboard/communication?${params.toString()}`;
}

function newRequestId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID().replace(/-/g, "");
  }
  return `r${Date.now()}${Math.random().toString(36).slice(2, 10)}`;
}

export default function SmsConversationsPanel({
  rows,
  total,
  query,
  archivedOnly,
  unreadOnly,
  selectedThreadId,
  selected,
  messages,
  practiceCreditsRemaining,
  businessName,
  composeCustomers,
}: {
  rows: ConversationListRow[];
  total: number;
  query: string;
  archivedOnly: boolean;
  unreadOnly: boolean;
  selectedThreadId: string | null;
  selected: ConversationListRow | null;
  messages: ConversationMessageRow[];
  practiceCreditsRemaining: number;
  businessName: string;
  composeCustomers: { id: string; name: string | null; phone: string | null; email: string | null }[];
}) {
  const router = useRouter();
  const [draftQ, setDraftQ] = useState(query);
  const [pending, startTransition] = useTransition();
  const [body, setBody] = useState("");
  const [confirmPractice, setConfirmPractice] = useState(false);
  const [requestId, setRequestId] = useState(newRequestId);
  const [practiceBody, setPracticeBody] = useState("Hi — can I still pick up today?");
  const [practiceCustomerId, setPracticeCustomerId] = useState(
    composeCustomers[0]?.id ?? "",
  );
  const [practiceRequestId, setPracticeRequestId] = useState(newRequestId);
  const formId = useId();

  const [replyState, replyAction, replyPending] = useActionState<
    ConversationReplyState | null,
    FormData
  >(replySmsConversationAction, null);

  const [practiceState, practiceAction, practicePending] = useActionState<
    PracticeInboundState | null,
    FormData
  >(injectPracticeInboundAction, null);

  useEffect(() => {
    if (!selectedThreadId) return;
    void markSmsConversationReadAction(selectedThreadId).then(() => {
      startTransition(() => router.refresh());
    });
  }, [selectedThreadId, router]);

  useEffect(() => {
    if (replyState?.ok) {
      setBody("");
      setConfirmPractice(false);
      setRequestId(newRequestId());
      startTransition(() => router.refresh());
    }
  }, [replyState, router]);

  useEffect(() => {
    if (practiceState?.ok) {
      setPracticeRequestId(newRequestId());
      startTransition(() => {
        router.push(
          hrefFor({
            q: draftQ,
            archived: archivedOnly,
            unread: unreadOnly,
            threadId: practiceState.threadId,
          }),
        );
      });
    }
  }, [practiceState, archivedOnly, unreadOnly, draftQ, router]);

  const preview = useMemo(() => {
    const finalBody = composeFinalSmsBody({
      purpose: "TRANSACTIONAL",
      body,
      businessName,
    });
    const analysis = analyzeSmsBody(finalBody);
    return { finalBody, segments: analysis.segmentCount, chars: finalBody.length };
  }, [body, businessName]);

  return (
    <div className="flex flex-col gap-6">
      <section className="dash-card flex flex-col gap-4 px-5 py-6">
        <div>
          <h2 className="text-lg font-semibold">Conversations</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Two-way SMS inbox for this business. Practice replies never reach a phone. Unattributed
            shared-number inbound stays out of every vendor inbox.
          </p>
        </div>

        <form
          className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(() => {
              router.push(
                hrefFor({
                  q: draftQ,
                  archived: archivedOnly,
                  unread: unreadOnly,
                  threadId: selectedThreadId,
                }),
              );
            });
          }}
        >
          <label className="flex min-w-[12rem] flex-1 flex-col gap-1 text-sm">
            <span className="font-medium">Search customers</span>
            <input
              type="search"
              value={draftQ}
              onChange={(e) => setDraftQ(e.target.value)}
              placeholder="Name, phone, or message"
              className="rounded-md border border-[var(--line)] bg-white px-3 py-2"
            />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={unreadOnly}
              onChange={(e) => {
                startTransition(() => {
                  router.push(
                    hrefFor({
                      q: draftQ,
                      archived: archivedOnly,
                      unread: e.target.checked,
                      threadId: selectedThreadId,
                    }),
                  );
                });
              }}
            />
            Unread only
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={archivedOnly}
              onChange={(e) => {
                startTransition(() => {
                  router.push(
                    hrefFor({
                      q: draftQ,
                      archived: e.target.checked,
                      unread: unreadOnly,
                      threadId: null,
                    }),
                  );
                });
              }}
            />
            Archived
          </label>
          <button
            type="submit"
            disabled={pending}
            className="rounded-md bg-[var(--ink)] px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
          >
            Search
          </button>
        </form>

        <p className="text-xs text-[var(--muted)]">
          {total} conversation{total === 1 ? "" : "s"}
          {pending ? " · updating…" : ""}
        </p>
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)]">
        <section
          className="dash-card flex max-h-[70vh] flex-col overflow-hidden"
          aria-label="Conversation list"
        >
          <ul className="divide-y divide-[var(--line)] overflow-y-auto">
            {rows.length === 0 ? (
              <li className="px-4 py-10 text-center text-sm text-[var(--muted)]">
                No conversations yet. Inject a practice inbound below, or wait for a real reply once
                live SMS is enabled.
              </li>
            ) : (
              rows.map((row) => {
                const active = row.id === selectedThreadId;
                return (
                  <li key={row.id}>
                    <Link
                      href={hrefFor({
                        q: query,
                        archived: archivedOnly,
                        unread: unreadOnly,
                        threadId: row.id,
                      })}
                      className={`block px-4 py-3 transition-colors ${
                        active ? "bg-[var(--wash)]" : "hover:bg-[var(--wash)]/60"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[var(--ink)]">
                            {row.customerName || row.peerE164}
                          </p>
                          <p className="truncate text-xs text-[var(--muted)]">{row.peerE164}</p>
                        </div>
                        {row.unreadCount > 0 ? (
                          <span className="shrink-0 rounded-md bg-[var(--ink)] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                            {row.unreadCount}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-[var(--muted)]">
                        {row.lastPreview || "—"}
                      </p>
                      <p className="mt-1 text-[10px] text-[var(--muted)]">
                        {new Date(row.lastMessageAt).toLocaleString()}
                        {row.smsOptedOut ? " · opted out" : ""}
                      </p>
                    </Link>
                  </li>
                );
              })
            )}
          </ul>
        </section>

        <section className="dash-card flex min-h-[24rem] flex-col" aria-label="Conversation detail">
          {!selected ? (
            <div className="flex flex-1 items-center justify-center px-6 py-16 text-sm text-[var(--muted)]">
              Select a conversation to read and reply.
            </div>
          ) : (
            <>
              <header className="flex flex-col gap-3 border-b border-[var(--line)] px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <h3 className="truncate text-base font-semibold">
                    {selected.customerName || selected.peerE164}
                  </h3>
                  <p className="text-sm text-[var(--muted)]">{selected.peerE164}</p>
                  <div className="mt-2 flex flex-wrap gap-3 text-sm">
                    {selected.customerId ? (
                      <Link
                        href={`/dashboard/customers/${selected.customerId}`}
                        className="underline"
                      >
                        Customer profile
                      </Link>
                    ) : null}
                    {selected.recentOrderId ? (
                      <Link
                        href={`/dashboard/orders/${selected.recentOrderId}`}
                        className="underline"
                      >
                        Latest order
                      </Link>
                    ) : null}
                  </div>
                  {selected.smsOptedOut ? (
                    <p className="mt-2 text-sm text-red-700">
                      This customer opted out of SMS. Replies are blocked until they text START.
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  className="rounded-md border border-[var(--line)] px-3 py-1.5 text-sm"
                  onClick={() => {
                    void archiveSmsConversationAction(
                      selected.id,
                      !selected.archivedAt,
                    ).then(() => startTransition(() => router.refresh()));
                  }}
                >
                  {selected.archivedAt ? "Restore" : "Archive"}
                </button>
              </header>

              <div className="flex max-h-[40vh] flex-1 flex-col gap-3 overflow-y-auto px-5 py-4">
                {messages.map((m) => {
                  const inbound = m.direction === "INBOUND";
                  return (
                    <div
                      key={m.id}
                      className={`flex ${inbound ? "justify-start" : "justify-end"}`}
                    >
                      <div
                        className={`max-w-[min(100%,28rem)] rounded-lg px-3 py-2 text-sm ${
                          inbound
                            ? "bg-[var(--wash)] text-[var(--ink)]"
                            : "bg-[var(--ink)] text-white"
                        }`}
                      >
                        {m.isOptOutKeyword ? (
                          <p className="mb-1 text-[10px] uppercase tracking-wide opacity-70">
                            Opt-out keyword · not a marketing consent change beyond STOP/START
                          </p>
                        ) : null}
                        <p className="whitespace-pre-wrap break-words">{m.body}</p>
                        <div
                          className={`mt-1 flex flex-wrap items-center gap-2 text-[10px] ${
                            inbound ? "text-[var(--muted)]" : "text-white/70"
                          }`}
                        >
                          <span>{new Date(m.createdAt).toLocaleString()}</span>
                          <SmsStatusChip
                            provider={m.provider}
                            status={m.status}
                            attribution={m.attribution}
                          />
                          <span>
                            {m.provider === "DRY_RUN" ? "practice" : m.provider.toLowerCase()}
                          </span>
                          <span>
                            {m.segmentCount} seg · {m.purpose.toLowerCase()}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <form
                id={formId}
                action={replyAction}
                className="flex flex-col gap-3 border-t border-[var(--line)] px-5 py-4"
              >
                <input type="hidden" name="threadId" value={selected.id} />
                <input type="hidden" name="requestId" value={requestId} />
                <input
                  type="hidden"
                  name="confirmPractice"
                  value={confirmPractice ? "1" : "0"}
                />
                <label className="flex flex-col gap-1 text-sm">
                  <span className="font-medium">Reply (practice)</span>
                  <textarea
                    name="body"
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    rows={3}
                    maxLength={1000}
                    disabled={!!selected.smsOptedOut || !selected.customerId}
                    className="rounded-md border border-[var(--line)] bg-white px-3 py-2 disabled:opacity-60"
                    placeholder={
                      selected.smsOptedOut
                        ? "Customer opted out"
                        : selected.customerId
                          ? "Write a reply…"
                          : "Link a customer before replying"
                    }
                  />
                </label>
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--muted)]">
                  <span>
                    {preview.chars} characters · {preview.segments} SMS credit
                    {preview.segments === 1 ? "" : "s"} · {practiceCreditsRemaining} practice left
                  </span>
                  <label className="flex items-center gap-2 text-sm text-[var(--ink)]">
                    <input
                      type="checkbox"
                      checked={confirmPractice}
                      onChange={(e) => setConfirmPractice(e.target.checked)}
                      disabled={!!selected.smsOptedOut || !selected.customerId}
                    />
                    Practice reply — not a real text
                  </label>
                </div>
                {replyState && !replyState.ok ? (
                  <p className="text-sm text-red-700" role="alert">
                    {replyState.error}
                  </p>
                ) : null}
                {replyState?.ok ? (
                  <p className="text-sm text-green-800">Practice reply saved.</p>
                ) : null}
                <button
                  type="submit"
                  disabled={
                    replyPending ||
                    !!selected.smsOptedOut ||
                    !selected.customerId ||
                    !confirmPractice ||
                    !body.trim()
                  }
                  className="self-start rounded-md bg-[var(--ink)] px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
                >
                  {replyPending ? "Sending…" : "Send practice reply"}
                </button>
              </form>
            </>
          )}
        </section>
      </div>

      <section className="dash-card flex flex-col gap-4 px-5 py-6">
        <div>
          <h3 className="text-base font-semibold">Practice inbound</h3>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Simulate a customer reply without Twilio. Synthetic inbound never affects live shared-number
            attribution.
          </p>
        </div>
        <form action={practiceAction} className="flex flex-col gap-3 sm:max-w-xl">
          <input type="hidden" name="requestId" value={practiceRequestId} />
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Customer</span>
            <select
              name="customerId"
              value={practiceCustomerId}
              onChange={(e) => setPracticeCustomerId(e.target.value)}
              className="rounded-md border border-[var(--line)] bg-white px-3 py-2"
            >
              {composeCustomers.length === 0 ? (
                <option value="">No customers with phones</option>
              ) : (
                composeCustomers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name || "Customer"} {c.phone ? `(${c.phone})` : ""}
                  </option>
                ))
              )}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Inbound body</span>
            <textarea
              name="body"
              value={practiceBody}
              onChange={(e) => setPracticeBody(e.target.value)}
              rows={2}
              className="rounded-md border border-[var(--line)] bg-white px-3 py-2"
            />
          </label>
          {practiceState && !practiceState.ok ? (
            <p className="text-sm text-red-700" role="alert">
              {practiceState.error}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={practicePending || !practiceCustomerId}
            className="self-start rounded-md border border-[var(--line)] px-4 py-2 text-sm font-medium disabled:opacity-60"
          >
            {practicePending ? "Injecting…" : "Inject practice inbound"}
          </button>
        </form>
      </section>
    </div>
  );
}
