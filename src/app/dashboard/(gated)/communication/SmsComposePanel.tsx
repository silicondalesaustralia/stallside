"use client";

import { useActionState, useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { composeFinalSmsBody } from "@/lib/sms/body";
import { analyzeSmsBody } from "@/lib/sms/segments";
import {
  displayCustomerName,
  smsAudienceEligibility,
  type SmsAudienceCustomer,
} from "@/lib/sms/audience";
import { dryRunSmsAction, type DryRunSmsFormState } from "./sms-actions";
import SmsCustomerSearch from "./SmsCustomerSearch";

function newRequestId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID().replace(/-/g, "");
  }
  return `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

export default function SmsComposePanel({
  customers,
  businessName,
  practiceCreditsAvailable,
}: {
  customers: SmsAudienceCustomer[];
  businessName: string;
  practiceCreditsAvailable: number;
}) {
  const router = useRouter();
  const reactId = useId().replace(/:/g, "");
  const [requestId, setRequestId] = useState(() => `${reactId}${newRequestId()}`.slice(0, 128));
  const [query, setQuery] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [purpose, setPurpose] = useState<"MARKETING" | "TRANSACTIONAL">("MARKETING");
  const [body, setBody] = useState("");
  const [confirmed, setConfirmed] = useState(false);

  const selected = customers.find((c) => c.id === customerId) ?? null;
  const eligibility = selected ? smsAudienceEligibility(selected) : null;

  const finalBody = useMemo(
    () =>
      composeFinalSmsBody({
        purpose,
        body,
        businessName,
      }),
    [purpose, body, businessName],
  );
  const analysis = useMemo(() => analyzeSmsBody(finalBody || body), [finalBody, body]);
  const estimatedCredits = analysis.segmentCount;

  const canSubmit =
    Boolean(customerId) &&
    body.trim().length > 0 &&
    confirmed &&
    (purpose === "MARKETING"
      ? Boolean(eligibility?.eligibleMarketing)
      : Boolean(eligibility?.eligibleTransactional));

  const [state, action, pending] = useActionState<DryRunSmsFormState | null, FormData>(
    async (prev, formData) => {
      const result = await dryRunSmsAction(prev, formData);
      if (result.ok) {
        setRequestId(`${reactId}${newRequestId()}`.slice(0, 128));
        setConfirmed(false);
        router.refresh();
      }
      return result;
    },
    null,
  );

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(280px,340px)] lg:items-start">
      <section className="dash-card flex flex-col gap-4 px-5 py-6">
        <div>
          <h2 className="text-lg font-semibold">Create SMS</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Practice send only — we save the message and practice credits, but we don’t text
            anyone’s phone.
          </p>
        </div>

        <form action={action} className="flex flex-col gap-4">
          <input type="hidden" name="requestId" value={requestId} />
          <input type="hidden" name="customerId" value={customerId} />
          <input type="hidden" name="purpose" value={purpose} />
          <input type="hidden" name="confirmPractice" value={confirmed ? "1" : "0"} />

          <SmsCustomerSearch
            customers={customers}
            query={query}
            onQueryChange={setQuery}
            selectedId={customerId}
            onSelect={setCustomerId}
            purpose={purpose}
          />

          {selected ? (
            <p className="text-sm text-[var(--muted)]">
              Sending practice SMS to{" "}
              <span className="font-medium text-[var(--ink)]">
                {displayCustomerName(selected)}
              </span>
              {selected.phone ? ` · ${selected.phone}` : null}
            </p>
          ) : null}

          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-medium">What kind of text?</legend>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="radio"
                name="purposeUi"
                checked={purpose === "MARKETING"}
                onChange={() => setPurpose("MARKETING")}
                className="mt-1"
              />
              <span>
                <span className="font-medium">Marketing</span>
                <span className="block text-[var(--muted)]">
                  News, restocks, specials — needs opt-in. We add your business name and an
                  unsubscribe line.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="radio"
                name="purposeUi"
                checked={purpose === "TRANSACTIONAL"}
                onChange={() => setPurpose("TRANSACTIONAL")}
                className="mt-1"
              />
              <span>
                <span className="font-medium">Order update</span>
                <span className="block text-[var(--muted)]">
                  Short transactional note (practice only). Live order templates come later.
                </span>
              </span>
            </label>
          </fieldset>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Message</span>
            <textarea
              name="body"
              required
              rows={5}
              maxLength={1000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="rounded-md border border-[var(--line)] bg-white px-3 py-2"
              placeholder="Keep it short — customers read these on the go."
            />
          </label>

          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--muted)]">
            <span>
              {analysis.encoding} · {analysis.unitCount} / {analysis.unitsPerSegment} in this part
            </span>
            <span>
              {analysis.segmentCount || 0} message part
              {analysis.segmentCount === 1 ? "" : "s"}
            </span>
            <span>{analysis.remainingInSegment} left before another part</span>
          </div>

          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              className="mt-1"
            />
            <span>
              I understand this is a <strong>practice</strong> send — no real text will be
              delivered.
            </span>
          </label>

          <button
            type="submit"
            disabled={pending || !canSubmit}
            className="self-start rounded-full bg-[var(--field)] px-4 py-2 text-sm font-semibold text-[var(--ink-on-dark)] disabled:opacity-50"
          >
            {pending ? "Saving practice SMS…" : "Save practice SMS"}
          </button>

          {state?.ok === true ? (
            <p className="text-sm text-emerald-800" role="status">
              Practice SMS saved
              {state.replayed ? " (same as last submit)" : ""} · {state.segmentCount} part
              {state.segmentCount === 1 ? "" : "s"} · no phone message sent · live credits
              unchanged.
            </p>
          ) : null}
          {state?.ok === false ? (
            <p className="text-sm text-red-700" role="alert">
              {state.error}
            </p>
          ) : null}
        </form>
      </section>

      <aside className="dash-card flex flex-col gap-3 px-5 py-6 lg:sticky lg:top-4">
        <h3 className="text-base font-semibold">Phone preview</h3>
        <p className="text-xs text-[var(--muted)]">
          Final text as it would look — including your name and unsubscribe line for marketing.
        </p>
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--wash)] px-4 py-4">
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--ink)]">
            {finalBody.trim() || "Your message will show up here…"}
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <div>
            <dt className="text-xs text-[var(--muted)]">Estimated practice credits</dt>
            <dd className="font-semibold">{estimatedCredits || "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--muted)]">Practice credits left</dt>
            <dd className="font-semibold">{practiceCreditsAvailable.toLocaleString("en-AU")}</dd>
          </div>
        </dl>
        {purpose === "MARKETING" && body.trim() ? (
          <p className="text-xs text-[var(--muted)]">
            Marketing texts always include your business name and “Reply STOP to unsubscribe”.
          </p>
        ) : null}
      </aside>
    </div>
  );
}
