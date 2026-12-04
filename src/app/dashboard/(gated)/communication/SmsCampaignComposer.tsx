"use client";

import { useActionState, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { composeFinalSmsBody } from "@/lib/sms/body";
import { analyzeSmsBody } from "@/lib/sms/segments";
import { previewPersonalizedSmsBody } from "@/lib/sms/personalize";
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
  lists,
  products,
  templates,
  customers,
  initial,
}: {
  businessName: string;
  practiceCreditsRemaining: number;
  lists: ListOpt[];
  products: ProductOpt[];
  templates: TemplateOpt[];
  customers: SmsAudienceCustomer[];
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
  const [scheduledAt, setScheduledAt] = useState(initial?.scheduledAt ?? "");
  const [confirmed, setConfirmed] = useState(false);
  const [estimate, setEstimate] = useState({
    recipientCount: initial?.recipientCount ?? 0,
    estimatedCredits: initial?.estimatedCredits ?? 0,
  });
  const [estimating, startEstimate] = useTransition();
  const [campaignId, setCampaignId] = useState(initial?.id ?? "");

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
    const handle = setTimeout(() => {
      if (!body.trim()) {
        setEstimate({ recipientCount: 0, estimatedCredits: 0 });
        return;
      }
      startEstimate(async () => {
        const result = await estimateSmsCampaignAction({
          body,
          audienceType,
          audienceRefId: resolvedRefId || null,
          audienceCustomerIds: audienceType === "manual" ? manualIds : undefined,
        });
        if (result.ok) {
          setEstimate({
            recipientCount: result.recipientCount,
            estimatedCredits: result.estimatedCredits,
          });
        }
      });
    }, 400);
    return () => clearTimeout(handle);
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
      }
      return result;
    },
    null,
  );

  const state = runState ?? draftState;
  const pending = draftPending || runPending;

  function fillHidden(fd: FormData) {
    fd.set("campaignId", campaignId);
    fd.set("name", name);
    fd.set("body", body);
    fd.set("audienceType", audienceType);
    fd.set("audienceRefId", resolvedRefId);
    fd.set("audienceCustomerIds", manualIds.join(","));
    fd.set("templateId", templateId);
    fd.set("scheduledAt", scheduledAt);
    fd.set("confirmedCredits", String(estimate.estimatedCredits));
    fd.set("confirmPractice", confirmed ? "1" : "0");
  }

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(280px,340px)] lg:items-start">
      <section className="dash-card flex flex-col gap-4 px-5 py-6">
        <div>
          <h2 className="text-lg font-semibold">
            {campaignId ? "Edit practice campaign" : "Create practice campaign"}
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Practice only — we simulate delivery and practice credits. No live Twilio send.
          </p>
        </div>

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

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Message</span>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={5}
              className="rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2"
              placeholder="Hi {{firstName}}, this weekend we’re offering…"
            />
            <span className="text-xs text-[var(--muted)]">
              Use {"{{firstName}}"} for personalisation. Final preview adds your business name and
              STOP footer.
            </span>
          </label>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Schedule (optional)</span>
            <input
              type="datetime-local"
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
              className="rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2"
            />
          </label>

          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              className="mt-1"
            />
            <span>
              I understand this is a <strong>practice</strong> campaign — no real texts will be
              sent.
            </span>
          </label>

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
                className="rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2 text-sm font-medium"
              >
                {draftPending ? "Saving…" : "Save draft"}
              </button>
            </form>
            <form
              action={async (fd) => {
                fillHidden(fd);
                fd.set("sendNow", scheduledAt ? "0" : "1");
                await runAction(fd);
              }}
            >
              <button
                type="submit"
                disabled={pending || !confirmed || estimate.estimatedCredits <= 0}
                className="rounded-lg bg-[var(--ink)] px-3 py-2 text-sm font-medium text-[var(--paper)] disabled:opacity-50"
              >
                {runPending
                  ? "Starting…"
                  : scheduledAt
                    ? "Schedule practice campaign"
                    : "Run practice campaign now"}
              </button>
            </form>
            <button
              type="button"
              className="rounded-lg px-3 py-2 text-sm text-[var(--muted)] underline"
              onClick={async () => {
                if (!name.trim() || !body.trim()) return;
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
      </section>

      <aside className="dash-card flex flex-col gap-4 px-5 py-6">
        <div>
          <h3 className="text-sm font-semibold">Final preview</h3>
          <p className="mt-1 whitespace-pre-wrap rounded-lg bg-[var(--wash)] px-3 py-3 text-sm">
            {finalPreview || "Your final message will appear here."}
          </p>
          <p className="mt-2 text-xs text-[var(--muted)]">
            Sample uses first name “Alex”. {analysis.unitCount} of{" "}
            {analysis.unitsPerSegment || 160} characters · {analysis.segmentCount} SMS credit per
            recipient (varies with name length).
          </p>
        </div>
        <div>
          <h3 className="text-sm font-semibold">Audience estimate</h3>
          <p className="mt-1 text-sm">
            {estimating ? (
              "Calculating…"
            ) : (
              <>
                <strong>{estimate.recipientCount}</strong> eligible recipients
                <br />
                <strong>{estimate.estimatedCredits}</strong> practice credits (personalised
                segments)
              </>
            )}
          </p>
          <p className="mt-2 text-xs text-[var(--muted)]">
            Practice balance remaining: {practiceCreditsRemaining}
          </p>
        </div>
      </aside>
    </div>
  );
}
