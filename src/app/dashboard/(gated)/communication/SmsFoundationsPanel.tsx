"use client";

import { useActionState } from "react";
import { dryRunSmsAction, type DryRunSmsFormState } from "./sms-actions";

type CustomerOption = { id: string; name: string | null; phone: string | null; smsMarketingOptIn: boolean; smsOptedOut: boolean };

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

export default function SmsFoundationsPanel({
  customers,
  messages,
  creditAvailable,
  creditAllowance,
}: {
  customers: CustomerOption[];
  messages: MessageRow[];
  creditAvailable: number;
  creditAllowance: number;
}) {
  const [state, action, pending] = useActionState<DryRunSmsFormState | null, FormData>(
    dryRunSmsAction,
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
            Live sending is off. Dry-run records an audit row and credit ledger entry without calling
            Twilio. Marketing requires opt-in; opted-out customers are blocked.
          </p>
        </div>
        <p className="text-sm text-[var(--muted)]">
          Credits (foundations): {creditAvailable} available · {creditAllowance} monthly allowance
          (enforcement off by default).
        </p>
      </section>

      <section className="dash-card flex flex-col gap-4 px-5 py-6">
        <h3 className="text-base font-semibold">Dry-run send</h3>
        <form action={action} className="flex flex-col gap-3">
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
              {state.segmentCount === 1 ? "" : "s"}). No Twilio HTTP.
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
