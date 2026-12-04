"use client";

import { useActionState, useId, useState } from "react";
import { dryRunSmsAction, type DryRunSmsFormState } from "./sms-actions";

type CustomerOption = {
  id: string;
  name: string | null;
  phone: string | null;
  smsMarketingOptIn: boolean;
  smsOptedOut: boolean;
};

type MessageRow = {
  id: string;
  toE164: string;
  body: string;
  purpose: string;
  provider: string;
  status: string;
  segmentCount: number;
  createdAt: string;
};

function newRequestId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID().replace(/-/g, "");
  }
  return `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

export default function SmsFoundationsPanel({
  customers,
  messages,
  creditAvailable,
  creditAllowance,
}: {
  customers: CustomerOption[];
  messages: MessageRow[];
  /** Simulated dry-run balance only — not live customer credits. */
  creditAvailable: number;
  creditAllowance: number;
}) {
  const reactId = useId().replace(/:/g, "");
  const [requestId, setRequestId] = useState(() => `${reactId}${newRequestId()}`.slice(0, 128));
  const [state, action, pending] = useActionState<DryRunSmsFormState | null, FormData>(
    async (prev, formData) => {
      const result = await dryRunSmsAction(prev, formData);
      // After a successful send, mint a fresh request id so the next submit is a new idempotency key.
      if (result.ok) setRequestId(`${reactId}${newRequestId()}`.slice(0, 128));
      return result;
    },
    null,
  );

  return (
    <div className="flex flex-col gap-6">
      <section className="dash-card flex flex-col gap-3 px-5 py-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
            Foundations (dry-run)
          </p>
          <h2 className="mt-1 text-lg font-semibold">SMS</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Live sending is off. Dry-run records an audit row and a <strong>simulated</strong> credit
            ledger entry without calling Twilio or consuming real customer SMS credits. Marketing
            requires opt-in; opted-out customers are blocked. Allowance figures are{" "}
            <strong>dev placeholders only</strong>, not final entitlements.
          </p>
        </div>
        <p className="text-sm text-[var(--muted)]">
          Simulated dry-run credits: {creditAvailable} available · {creditAllowance} monthly
          placeholder (live customer balances untouched).
        </p>
      </section>

      <section className="dash-card flex flex-col gap-4 px-5 py-6">
        <h3 className="text-base font-semibold">Dry-run send</h3>
        <form action={action} className="flex flex-col gap-3">
          <input type="hidden" name="requestId" value={requestId} />
          <label className="flex flex-col gap-1 text-sm">
            Customer
            <select
              name="customerId"
              required
              className="rounded-md border border-[var(--line)] bg-white px-3 py-2"
              defaultValue=""
            >
              <option value="" disabled>
                Select…
              </option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {(c.name || "Customer") +
                    (c.phone ? ` · ${c.phone}` : " · no phone") +
                    (c.smsOptedOut ? " · opted out" : c.smsMarketingOptIn ? " · marketing ok" : "")}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Purpose
            <select
              name="purpose"
              className="rounded-md border border-[var(--line)] bg-white px-3 py-2"
              defaultValue="MARKETING"
            >
              <option value="MARKETING">Marketing</option>
              <option value="TRANSACTIONAL">Transactional</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Message
            <textarea
              name="body"
              required
              rows={3}
              maxLength={1000}
              className="rounded-md border border-[var(--line)] bg-white px-3 py-2"
              placeholder="Short SMS body…"
            />
          </label>
          <button
            type="submit"
            disabled={pending || customers.length === 0}
            className="self-start rounded-full bg-[var(--field)] px-4 py-2 text-sm font-semibold text-[var(--ink-on-dark)] disabled:opacity-50"
          >
            {pending ? "Recording…" : "Dry-run send"}
          </button>
          {state?.ok === true ? (
            <p className="text-sm text-emerald-800">
              Dry-run saved ({state.segmentCount} segment
              {state.segmentCount === 1 ? "" : "s"}). No Twilio HTTP. Live credits unchanged.
            </p>
          ) : null}
          {state?.ok === false ? (
            <p className="text-sm text-red-700">{state.error}</p>
          ) : null}
        </form>
        {customers.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">
            Add a customer with a phone number to try dry-run.
          </p>
        ) : null}
      </section>

      <section className="dash-card flex flex-col gap-3 px-5 py-6">
        <h3 className="text-base font-semibold">Recent SMS audit</h3>
        {messages.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">No SMS audit rows yet.</p>
        ) : (
          <ul className="divide-y divide-[var(--line)]">
            {messages.map((m) => (
              <li key={m.id} className="flex flex-col gap-1 py-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[var(--wash)] px-2 py-0.5 text-xs font-semibold">
                    {m.provider}/{m.status}
                  </span>
                  <span className="text-xs text-[var(--muted)]">{m.purpose}</span>
                  <span className="text-xs text-[var(--muted)]">
                    {m.segmentCount} seg · {new Date(m.createdAt).toLocaleString()}
                  </span>
                </div>
                <p className="font-medium">{m.toE164}</p>
                <p className="text-[var(--muted)]">{m.body}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
