"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { composeFinalSmsBody } from "@/lib/sms/body";
import { analyzeSmsBody } from "@/lib/sms/segments";
import { previewPersonalizedSmsBody } from "@/lib/sms/personalize";
import { timezoneLabel } from "@/lib/sms/timezone";
import {
  approveAndRunSmsCampaignAction,
  estimateSmsCampaignAction,
  saveSmsCampaignDraftAction,
  saveSmsTemplateAction,
  type SmsCampaignFormState,
} from "./sms-campaign-actions";
import type { SmsAudienceCustomer } from "@/lib/sms/audience";
import SmsCustomerSearch from "./SmsCustomerSearch";

type ListOpt = { id: string; name: string };
type ProductOpt = { id: string; name: string };
type TemplateOpt = { id: string; name: string; body: string };

export default function SmsCampaignComposer({
  businessName,
  practiceCreditsRemaining,
  commercialCreditsAvailable = 0,
  commercialCreditsLow = false,
  lists,
  products,
  templates,
  customers,
  timezone,
  initial,
}: {
  businessName: string;
  practiceCreditsRemaining: number;
  commercialCreditsAvailable?: number;
  commercialCreditsLow?: boolean;
  lists: ListOpt[];
  products: ProductOpt[];
  templates: TemplateOpt[];
  customers: SmsAudienceCustomer[];
  timezone: string;
  initial?: {
    id?: string;
    name?: string;
    body?: string;
    audienceType?: string;
    audienceRefId?: string | null;
    audienceCustomerIds?: string[];
    scheduledAt?: string | null;
    estimatedCredits?: number;
    recipientCount?: number;
  };
}) {
  const router = useRouter();
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const [name, setName] = useState(initial?.name ?? "");
  const [body, setBody] = useState(initial?.body ?? "");
  const [audienceType, setAudienceType] = useState(initial?.audienceType ?? "all_marketing");
  const [audienceRefId, setAudienceRefId] = useState(initial?.audienceRefId ?? "");
  const [productIds, setProductIds] = useState<string[]>(
    initial?.audienceType === "product" && initial.audienceRefId
      ? initial.audienceRefId.split(",").filter(Boolean)
      : [],
  );
  const [manualIds, setManualIds] = useState<string[]>(initial?.audienceCustomerIds ?? []);
  const [templateId, setTemplateId] = useState("");
  const [deliveryMode, setDeliveryMode] = useState<"now" | "schedule">(
    initial?.scheduledAt ? "schedule" : "now",
  );
  const [scheduledAt, setScheduledAt] = useState(initial?.scheduledAt ?? "");
  const [confirmedPractice, setConfirmedPractice] = useState(false);
  const [confirmedReview, setConfirmedReview] = useState(false);
  const [step, setStep] = useState<"edit" | "review">("edit");
  const [estimate, setEstimate] = useState<{
    recipientCount: number | null;
    estimatedCredits: number | null;
  }>({
    recipientCount: initial?.recipientCount ?? null,
    estimatedCredits: initial?.estimatedCredits ?? null,
  });
  const [estimating, setEstimating] = useState(false);
  const [campaignId, setCampaignId] = useState(initial?.id ?? "");
  const [needsReconfirm, setNeedsReconfirm] = useState(false);
  const estimateSeq = useRef(0);

  const personalized = useMemo(() => previewPersonalizedSmsBody(body), [body]);
  const finalPreview = useMemo(
    () =>
      composeFinalSmsBody({
        purpose: "MARKETING",
        body: personalized,
        businessName,
      }),
    [personalized, businessName],
  );
  const analysis = useMemo(() => analyzeSmsBody(finalPreview), [finalPreview]);

  const resolvedRefId =
    audienceType === "product"
      ? productIds.join(",")
      : audienceType === "list"
        ? audienceRefId
        : "";

  useEffect(() => {
    const seq = ++estimateSeq.current;
    if (!body.trim()) {
      const clear = setTimeout(() => {
        if (estimateSeq.current !== seq) return;
        setEstimating(false);
        setEstimate({ recipientCount: null, estimatedCredits: null });
      }, 0);
      return () => clearTimeout(clear);
    }
    // Debounced refresh — keep prior numbers visible (avoid misleading zeros).
    const handle = setTimeout(() => {
      if (estimateSeq.current !== seq) return;
      setEstimating(true);
      void (async () => {
        try {
          const result = await estimateSmsCampaignAction({
            body,
            audienceType,
            audienceRefId: resolvedRefId || null,
            audienceCustomerIds: audienceType === "manual" ? manualIds : undefined,
          });
          if (estimateSeq.current !== seq) return;
          if (result.ok) {
            setEstimate({
              recipientCount: result.recipientCount,
              estimatedCredits: result.estimatedCredits,
            });
          }
        } catch {
          // Leave last good estimate visible.
        } finally {
          if (estimateSeq.current === seq) setEstimating(false);
        }
      })();
    }, 350);
    return () => {
      clearTimeout(handle);
    };
  }, [body, audienceType, resolvedRefId, manualIds]);

  const [draftState, draftAction, draftPending] = useActionState<
    SmsCampaignFormState | null,
    FormData
  >(async (prev, formData) => {
    const result = await saveSmsCampaignDraftAction(prev, formData);
    if (result.ok) {
      setCampaignId(result.campaignId);
      router.refresh();
    }
    return result;
  }, null);

  const [runState, runAction, runPending] = useActionState<SmsCampaignFormState | null, FormData>(
    async (prev, formData) => {
      const draft = await saveSmsCampaignDraftAction(null, formData);
      if (!draft.ok) return draft;
      formData.set("campaignId", draft.campaignId);
      setCampaignId(draft.campaignId);
      const result = await approveAndRunSmsCampaignAction(prev, formData);
      if (result.ok) {
        router.push(`/dashboard/communication/sms-campaigns/${result.campaignId}`);
        router.refresh();
      } else if (result.needsReconfirm) {
        setNeedsReconfirm(true);
        if (result.newEstimate != null) {
          setEstimate((e) => ({ ...e, estimatedCredits: result.newEstimate! }));
        }
      }
      return result;
    },
    null,
  );

  const state = runState ?? draftState;
  const pending = draftPending || runPending;
  const creditsReady = estimate.estimatedCredits != null && !estimating;
  const canReview =
    Boolean(name.trim()) &&
    Boolean(body.trim()) &&
    creditsReady &&
    (estimate.estimatedCredits ?? 0) > 0 &&
    (deliveryMode === "now" || Boolean(scheduledAt));

  function fillHidden(fd: FormData) {
    fd.set("campaignId", campaignId);
    fd.set("name", name);
    fd.set("body", body);
    fd.set("audienceType", audienceType);
    fd.set("audienceRefId", resolvedRefId);
    fd.set("audienceCustomerIds", manualIds.join(","));
    fd.set("templateId", templateId);
    fd.set("timezone", timezone);
    fd.set("scheduledAt", deliveryMode === "schedule" ? scheduledAt : "");
    fd.set("confirmedCredits", String(estimate.estimatedCredits ?? 0));
    fd.set("confirmPractice", confirmedPractice ? "1" : "0");
    fd.set("confirmReview", confirmedReview ? "1" : "0");
    fd.set("sendNow", deliveryMode === "now" ? "1" : "0");
    fd.set("reconfirm", needsReconfirm ? "1" : "0");
  }

  function insertFirstName() {
    const el = bodyRef.current;
    const token = "{{firstName}}";
    if (!el) {
      setBody((b) => `${b}${token}`);
      return;
    }
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    const next = body.slice(0, start) + token + body.slice(end);
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + token.length;
      el.setSelectionRange(pos, pos);
    });
  }

  const estimatePanel = (
    <div className="flex flex-col gap-3">
      <div>
        <h3 className="text-sm font-semibold">Final preview</h3>
        <p className="mt-1 whitespace-pre-wrap rounded-lg bg-[var(--wash)] px-3 py-3 text-sm">
          {finalPreview || "Your final message will appear here."}
        </p>
        <p className="mt-2 text-xs text-[var(--muted)]">
          Sample uses first name “Alex”. {analysis.unitCount} of {analysis.unitsPerSegment || 160}{" "}
          characters · {analysis.segmentCount} SMS credit per recipient (varies with name length).
        </p>
      </div>
      <div>
        <h3 className="text-sm font-semibold">Audience estimate</h3>
        <p className="mt-1 text-sm" aria-live="polite">
          {estimate.recipientCount == null && estimating ? (
            <span className="text-[var(--muted)]">Calculating audience…</span>
          ) : estimate.recipientCount == null ? (
            <span className="text-[var(--muted)]">Enter a message to estimate recipients.</span>
          ) : (
            <>
              <strong>{estimate.recipientCount}</strong> eligible recipients
              <br />
              <strong>{estimate.estimatedCredits}</strong> practice credits (personalised segments)
              {estimating ? (
                <span className="ml-2 text-xs text-[var(--muted)]">Updating…</span>
              ) : null}
            </>
          )}
        </p>
        <p className="mt-2 text-xs text-[var(--muted)]">
          Practice balance remaining: {practiceCreditsRemaining}
        </p>
        {estimate.estimatedCredits != null &&
        estimate.estimatedCredits > practiceCreditsRemaining ? (
          <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Estimated practice credits ({estimate.estimatedCredits}) exceed practice
            balance ({practiceCreditsRemaining}). Reduce audience or wait for the
            monthly practice reset.
          </p>
        ) : null}
        {commercialCreditsLow ||
        (estimate.estimatedCredits != null &&
          estimate.estimatedCredits > commercialCreditsAvailable) ? (
          <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Commercial SMS credits look low ({commercialCreditsAvailable} available
            {estimate.estimatedCredits != null
              ? `; this campaign would need about ${estimate.estimatedCredits}`
              : ""}
            ). Live enforcement stays off until `SMS_CREDIT_ENFORCEMENT` is enabled;
            buy packs remain disabled until commercial approval.
          </p>
        ) : null}
      </div>
      <div>
        <h3 className="text-sm font-semibold">Delivery</h3>
        <p className="mt-1 text-sm text-[var(--muted)]">
          {deliveryMode === "now"
            ? "Send now (practice simulation)"
            : `Schedule for later · ${timezoneLabel(timezone)}`}
          {deliveryMode === "schedule" && scheduledAt ? (
            <>
              <br />
              Local: {scheduledAt.replace("T", " ")}
            </>
          ) : null}
        </p>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(280px,340px)] lg:items-start">
      <section className="dash-card flex flex-col gap-4 px-5 py-6">
        <div>
          <h2 className="text-lg font-semibold">
            {step === "review"
              ? "Review practice campaign"
              : campaignId
                ? "Edit practice campaign"
                : "Create practice campaign"}
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Practice only — we simulate delivery and practice credits. No live Twilio send.
          </p>
        </div>

        {step === "edit" ? (
          <div className="flex flex-col gap-4">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Campaign name</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2"
                placeholder="Weekend special"
              />
            </label>

            {templates.length > 0 ? (
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium">Reusable template</span>
                <select
                  className="rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2"
                  value={templateId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setTemplateId(id);
                    const t = templates.find((x) => x.id === id);
                    if (t) setBody(t.body);
                  }}
                >
                  <option value="">Start from scratch</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            <fieldset className="flex flex-col gap-2">
              <legend className="text-sm font-medium">Audience</legend>
              {(
                [
                  ["all_marketing", "All eligible marketing customers"],
                  ["list", "Saved customer list"],
                  ["product", "Previous purchasers of selected products"],
                  ["manual", "Manual customer selection"],
                ] as const
              ).map(([value, label]) => (
                <label key={value} className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="audienceTypeUi"
                    value={value}
                    checked={audienceType === value}
                    onChange={() => setAudienceType(value)}
                  />
                  {label}
                </label>
              ))}
            </fieldset>

            {audienceType === "list" ? (
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium">Saved list</span>
                <select
                  className="rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2"
                  value={audienceRefId}
                  onChange={(e) => setAudienceRefId(e.target.value)}
                >
                  <option value="">Choose a list</option>
                  {lists.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            {audienceType === "product" ? (
              <div className="flex flex-col gap-2 text-sm">
                <span className="font-medium">Products</span>
                <div className="max-h-48 overflow-y-auto rounded-lg border border-[var(--line)] p-2">
                  {products.length === 0 ? (
                    <p className="text-[var(--muted)]">No products found.</p>
                  ) : (
                    products.map((p) => (
                      <label key={p.id} className="flex items-center gap-2 py-1">
                        <input
                          type="checkbox"
                          checked={productIds.includes(p.id)}
                          onChange={(e) => {
                            setProductIds((prev) =>
                              e.target.checked ? [...prev, p.id] : prev.filter((x) => x !== p.id),
                            );
                          }}
                        />
                        {p.name}
                      </label>
                    ))
                  )}
                </div>
              </div>
            ) : null}

            {audienceType === "manual" ? (
              <div className="flex flex-col gap-2 text-sm">
                <span className="font-medium">Customers</span>
                <SmsCustomerSearch
                  initialCustomers={customers}
                  selectedId=""
                  purpose="MARKETING"
                  onSelect={(id) => {
                    setManualIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
                  }}
                />
                {manualIds.length > 0 ? (
                  <ul className="text-xs text-[var(--muted)]">
                    {manualIds.map((id) => {
                      const c = customers.find((x) => x.id === id);
                      return (
                        <li key={id} className="flex items-center justify-between gap-2 py-0.5">
                          <span>{c?.name || id}</span>
                          <button
                            type="button"
                            className="text-[var(--ink)] underline"
                            onClick={() => setManualIds((prev) => prev.filter((x) => x !== id))}
                          >
                            Remove
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </div>
            ) : null}

            <div className="flex flex-col gap-1 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">Message</span>
                <button
                  type="button"
                  onClick={insertFirstName}
                  className="rounded-lg border border-[var(--line)] bg-[var(--paper)] px-2.5 py-1 text-xs font-medium text-[var(--ink)]"
                >
                  Insert first name
                </button>
              </div>
              <textarea
                ref={bodyRef}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={5}
                className="rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2"
                placeholder="Hi {{firstName}}, this weekend we’re offering…"
              />
              <span className="text-xs text-[var(--muted)]">
                Use Insert first name for personalisation. Final preview adds your business name and
                STOP footer.
              </span>
            </div>

            <fieldset className="flex flex-col gap-2">
              <legend className="text-sm font-medium">When to run</legend>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="deliveryMode"
                  checked={deliveryMode === "now"}
                  onChange={() => setDeliveryMode("now")}
                />
                Send now — practice simulation immediately
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="deliveryMode"
                  checked={deliveryMode === "schedule"}
                  onChange={() => setDeliveryMode("schedule")}
                />
                Schedule for later — practice run at the chosen time
              </label>
            </fieldset>

            {deliveryMode === "schedule" ? (
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium">Schedule time</span>
                <input
                  type="datetime-local"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  className="rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2"
                />
                <span className="text-xs text-[var(--muted)]">
                  Times are in {timezoneLabel(timezone)} and stored as UTC.
                </span>
              </label>
            ) : null}

            {/* Mobile: show preview before advancing */}
            <div className="dash-card flex flex-col gap-3 px-4 py-4 lg:hidden">{estimatePanel}</div>

            {state && !state.ok ? (
              <p className="text-sm text-rose-700" role="alert">
                {state.error}
              </p>
            ) : null}
            {state && state.ok && state.message ? (
              <p className="text-sm text-emerald-800">{state.message}</p>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <form
                action={async (fd) => {
                  fillHidden(fd);
                  await draftAction(fd);
                }}
              >
                <button
                  type="submit"
                  disabled={pending}
                  className="rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {draftPending ? "Saving…" : "Save draft"}
                </button>
              </form>
              <button
                type="button"
                disabled={pending || !canReview}
                onClick={() => setStep("review")}
                className="inline-flex items-center justify-center rounded-lg bg-[var(--ink)] px-3 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {estimating ? "Calculating…" : "Continue to review"}
              </button>
              <button
                type="button"
                className="rounded-lg px-3 py-2 text-sm text-[var(--muted)] underline disabled:cursor-not-allowed disabled:opacity-50"
                disabled={!name.trim() || !body.trim() || pending}
                onClick={async () => {
                  const fd = new FormData();
                  fd.set("name", `${name} template`);
                  fd.set("body", body);
                  await saveSmsTemplateAction(fd);
                  router.refresh();
                }}
              >
                Save as template
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="rounded-lg bg-[var(--wash)] px-4 py-3 text-sm">
              <p className="font-medium">{name}</p>
              <p className="mt-2 whitespace-pre-wrap">{finalPreview}</p>
              <p className="mt-3 text-[var(--muted)]">
                {estimating ? (
                  "Calculating audience…"
                ) : (
                  <>
                    {estimate.recipientCount ?? "—"} recipients · {estimate.estimatedCredits ?? "—"}{" "}
                    practice credits
                    <br />
                    {deliveryMode === "now"
                      ? "Delivery: Send now (practice)"
                      : `Delivery: Schedule ${scheduledAt.replace("T", " ")} (${timezoneLabel(timezone)})`}
                  </>
                )}
              </p>
            </div>

            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={confirmedReview}
                onChange={(e) => setConfirmedReview(e.target.checked)}
                className="mt-1"
              />
              <span>
                I’ve reviewed the final preview, recipient count and practice credit total above.
              </span>
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={confirmedPractice}
                onChange={(e) => setConfirmedPractice(e.target.checked)}
                className="mt-1"
              />
              <span>
                I understand this is a <strong>practice</strong> campaign — no real texts will be
                sent.
              </span>
            </label>
            {needsReconfirm ? (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950">
                Credit estimate changed. Confirm again to approve the new practice credit ceiling.
              </p>
            ) : null}

            {state && !state.ok ? (
              <p className="text-sm text-rose-700" role="alert">
                {state.error}
              </p>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2 text-sm font-medium"
                onClick={() => setStep("edit")}
                disabled={pending}
              >
                Back to edit
              </button>
              <form
                action={async (fd) => {
                  fillHidden(fd);
                  await runAction(fd);
                }}
              >
                <button
                  type="submit"
                  disabled={
                    pending ||
                    !confirmedPractice ||
                    !confirmedReview ||
                    !creditsReady ||
                    (estimate.estimatedCredits ?? 0) <= 0
                  }
                  className="inline-flex items-center justify-center rounded-lg bg-[var(--ink)] px-3 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {runPending
                    ? deliveryMode === "schedule"
                      ? "Scheduling…"
                      : "Starting…"
                    : deliveryMode === "schedule"
                      ? needsReconfirm
                        ? "Reconfirm & schedule practice"
                        : "Schedule practice campaign"
                      : needsReconfirm
                        ? "Reconfirm & send practice now"
                        : "Send practice campaign now"}
                </button>
              </form>
            </div>
          </div>
        )}
      </section>

      <aside className="dash-card hidden flex-col gap-4 px-5 py-6 lg:flex">{estimatePanel}</aside>
    </div>
  );
}
