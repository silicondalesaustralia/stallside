"use client";

import { useState, useTransition } from "react";
import {
  practiceTestSmsAutomationAction,
  setSmsAutomationEnabledAction,
} from "./sms-automation-actions";

export type AutomationRow = {
  key: string;
  title: string;
  triggerDescription: string;
  personalisationFields: string[];
  personalisationLabels: string[];
  templateBody: string;
  templatePreview: string;
  samplePreview: string;
  estimatedCredits: number;
  enabled: boolean;
};

export type AutomationActivityRow = {
  id: string;
  automationKey: string;
  eventName: string;
  status: string;
  statusLabel: string;
  orderId: string | null;
  orderRef: string | null;
  skipReason: string | null;
  errorMessage: string | null;
  scheduledFor: string | null;
  createdAt: string;
  messageId: string | null;
  isPracticeTest: boolean;
};

export default function SmsAutomationsPanel({
  automations,
  activity,
}: {
  automations: AutomationRow[];
  activity: AutomationActivityRow[];
}) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState(automations);
  const [activityRows, setActivityRows] = useState(activity);

  return (
    <div className="flex flex-col gap-6">
      <header className="dash-card p-4 sm:p-5">
        <h2 className="text-lg font-semibold text-[var(--ink)]">Automations</h2>
        <p className="mt-1 max-w-2xl text-sm text-[var(--muted)]">
          Practice transactional texts for trusted order events. All automations default
          off. Enabling never backfills past orders. A practice test never turns an
          automation on. Live Twilio stays off.
        </p>
        <p className="mt-2 max-w-2xl text-sm text-[var(--muted)]">
          Order confirmation and payment confirmation can both send on a single full
          payment when both are enabled.
        </p>
        {message ? (
          <p className="mt-3 text-sm text-[var(--ink)]" role="status">
            {message}
          </p>
        ) : null}
        {error ? (
          <p className="mt-3 text-sm text-red-700" role="alert">
            {error}
          </p>
        ) : null}
      </header>

      <div className="flex flex-col gap-4">
        {rows.map((row) => (
          <article key={row.key} className="dash-card p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-[var(--ink)]">{row.title}</h3>
                <p className="mt-1 text-sm text-[var(--muted)]">{row.triggerDescription}</p>
              </div>
              <label className="inline-flex items-center gap-2 text-sm text-[var(--ink)]">
                <input
                  type="checkbox"
                  className="h-4 w-4"
                  checked={row.enabled}
                  disabled={pending}
                  onChange={(e) => {
                    const enabled = e.target.checked;
                    setMessage(null);
                    setError(null);
                    setRows((prev) =>
                      prev.map((r) => (r.key === row.key ? { ...r, enabled } : r)),
                    );
                    startTransition(async () => {
                      const res = await setSmsAutomationEnabledAction(row.key, enabled);
                      if (!res.ok) {
                        setError(res.error);
                        setRows((prev) =>
                          prev.map((r) =>
                            r.key === row.key ? { ...r, enabled: !enabled } : r,
                          ),
                        );
                      } else {
                        setMessage(
                          enabled ? `${row.title} enabled.` : `${row.title} disabled.`,
                        );
                      }
                    });
                  }}
                />
                Enabled
              </label>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-[var(--muted)]">
                  Message template
                </p>
                <pre className="mt-1 whitespace-pre-wrap rounded-lg bg-[var(--wash)] p-3 text-sm text-[var(--ink)]">
                  {row.templatePreview || row.templateBody}
                </pre>
                <p className="mt-2 text-xs text-[var(--muted)]">
                  Personalisation:{" "}
                  {(row.personalisationLabels.length
                    ? row.personalisationLabels
                    : row.personalisationFields
                  ).join(", ")}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-[var(--muted)]">
                  Sample preview
                </p>
                <pre className="mt-1 whitespace-pre-wrap rounded-lg bg-[var(--wash)] p-3 text-sm text-[var(--ink)]">
                  {row.samplePreview}
                </pre>
                <p className="mt-2 text-sm text-[var(--muted)]">
                  Estimated practice credits:{" "}
                  <strong className="text-[var(--ink)]">{row.estimatedCredits}</strong>
                </p>
              </div>
            </div>

            <div className="mt-4">
              <button
                type="button"
                disabled={pending}
                className="inline-flex items-center justify-center rounded-lg bg-[var(--ink)] px-3 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
                onClick={() => {
                  setMessage(null);
                  setError(null);
                  startTransition(async () => {
                    const res = await practiceTestSmsAutomationAction(row.key);
                    if (!res.ok) {
                      setError(res.error);
                      return;
                    }
                    setMessage(res.message);
                    setActivityRows((prev) => [
                      {
                        id: `local-${Date.now()}`,
                        automationKey: row.key,
                        eventName: row.title,
                        status: "SENT",
                        statusLabel: "Practice completed",
                        orderId: null,
                        orderRef: null,
                        skipReason: null,
                        errorMessage: null,
                        scheduledFor: null,
                        createdAt: new Date().toISOString(),
                        messageId: null,
                        isPracticeTest: true,
                      },
                      ...prev,
                    ]);
                  });
                }}
              >
                {pending ? "Running…" : "Practice test"}
              </button>
            </div>
          </article>
        ))}
      </div>

      <section className="dash-card p-4 sm:p-5">
        <h3 className="text-base font-semibold text-[var(--ink)]">Recent activity</h3>
        {activityRows.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--muted)]">
            No automation activity yet. Enable an event for real order texts, or run a
            practice test (practice never enables an automation).
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--line)]">
            {activityRows.map((a) => (
              <li
                key={a.id}
                className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm"
              >
                <span className="text-[var(--ink)]">
                  <strong>{a.eventName || a.automationKey}</strong> · {a.statusLabel || a.status}
                  {a.isPracticeTest ? (
                    <span className="text-[var(--muted)]"> · manual practice</span>
                  ) : null}
                  {a.skipReason ? ` · ${a.skipReason}` : ""}
                  {a.orderRef ? (
                    <span className="text-[var(--muted)]"> · order {a.orderRef}</span>
                  ) : null}
                </span>
                <span className="text-xs text-[var(--muted)]">
                  {new Date(a.createdAt).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
