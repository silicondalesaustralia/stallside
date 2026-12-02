"use client";

import { useEffect, useState, useTransition } from "react";
import {
  createAndSendCommunication,
  previewCommunicationAudience,
  saveCommunicationDraft,
  sendCommunicationTest,
} from "../actions";
import { COMMUNICATION_TEMPLATES } from "@/lib/communication/templates";
import CommunicationAudienceFields from "./CommunicationAudienceFields";
import CommunicationEmailPreview from "./CommunicationEmailPreview";
import CommunicationRichTextEditor from "./CommunicationRichTextEditor";

type CustomerOpt = { id: string; name: string | null; email: string | null };
type ProductOpt = { id: string; name: string };
type ListOpt = { id: string; name: string };
type PageOpt = { id: string; title: string };
type PromoOpt = { id: string; name: string; code: string | null };

export type ComposerDraft = {
  id: string;
  audienceType: string;
  audienceRefId: string | null;
  subject: string;
  previewText: string | null;
  heading: string | null;
  body: string;
  ctaLabel: string | null;
  ctaUrl: string | null;
  imageUrl: string | null;
  promotionId: string | null;
  templateKey: string | null;
  scheduledAt: string | null;
};

const field =
  "rounded-lg border border-[var(--line)] bg-white px-3 py-2.5 text-sm";

export default function CommunicationComposer({
  customers,
  products,
  lists,
  preOrderPages,
  promotions,
  shopUrl,
  businessName,
  initialCustomerId,
  initialListId,
  initialListMembers,
  draft,
}: {
  customers: CustomerOpt[];
  products: ProductOpt[];
  lists: ListOpt[];
  preOrderPages: PageOpt[];
  promotions: PromoOpt[];
  shopUrl: string;
  businessName: string;
  initialCustomerId: string | null;
  initialListId: string | null;
  initialListMembers: { email: string }[];
  draft?: ComposerDraft | null;
}) {
  const [audienceType, setAudienceType] = useState(
    draft?.audienceType ??
      (initialListId ? "list" : initialCustomerId ? "customer" : "all_marketing"),
  );
  const [listId, setListId] = useState(
    draft?.audienceType === "list" && draft.audienceRefId
      ? draft.audienceRefId
      : (initialListId ?? ""),
  );
  const [selectedProducts, setSelectedProducts] = useState<string[]>(
    draft?.audienceType === "product" && draft.audienceRefId
      ? draft.audienceRefId.split(",").filter(Boolean)
      : [],
  );
  const [subject, setSubject] = useState(draft?.subject ?? "");
  const [previewText, setPreviewText] = useState(draft?.previewText ?? "");
  const [heading, setHeading] = useState(draft?.heading ?? "");
  const [body, setBody] = useState(draft?.body ?? "");
  const [ctaLabel, setCtaLabel] = useState(draft?.ctaLabel ?? "");
  const [ctaUrl, setCtaUrl] = useState(draft?.ctaUrl ?? "");
  const [imageUrl, setImageUrl] = useState(draft?.imageUrl ?? "");
  const [promotionId, setPromotionId] = useState(draft?.promotionId ?? "");
  const [templateKey, setTemplateKey] = useState(draft?.templateKey ?? "");
  const [scheduledLocal, setScheduledLocal] = useState(() => {
    if (!draft?.scheduledAt) return "";
    const d = new Date(draft.scheduledAt);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const [audienceCount, setAudienceCount] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function applyTemplate(key: string) {
    const t = COMMUNICATION_TEMPLATES.find((x) => x.key === key);
    if (!t) return;
    setTemplateKey(t.key);
    setSubject(t.subject);
    setPreviewText(t.previewText);
    setHeading(t.heading);
    setCtaLabel(t.ctaLabel);
    setBody(t.body);
    if (!ctaUrl && shopUrl) setCtaUrl(shopUrl);
    window.dispatchEvent(new CustomEvent("communication-fill-body", { detail: t.body }));
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const form = document.getElementById("communication-composer") as HTMLFormElement | null;
      if (!form) return;
      const fd = new FormData(form);
      void previewCommunicationAudience(fd).then((r) => setAudienceCount(r.count));
    }, 400);
    return () => window.clearTimeout(timer);
  }, [audienceType, listId, selectedProducts]);

  function runAction(
    action: (fd: FormData) => Promise<{ error?: string; ok?: boolean } | void>,
  ) {
    return (fd: FormData) => {
      setMessage(null);
      startTransition(async () => {
        const result = await action(fd);
        if (result && "error" in result && result.error) setMessage(result.error);
        else if (result && "ok" in result && result.ok) {
          setMessage("Test email sent to your contact address.");
        }
      });
    };
  }

  return (
    <form id="communication-composer" className="flex flex-col gap-4">
      {draft?.id ? <input type="hidden" name="campaignId" value={draft.id} /> : null}
      <input type="hidden" name="templateKey" value={templateKey} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(280px,420px)] lg:items-start">
        <div className="flex flex-col gap-4 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-5">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Template (optional)</span>
            <select
              className={field}
              value={templateKey}
              onChange={(e) => {
                const key = e.target.value;
                if (key) applyTemplate(key);
                else setTemplateKey("");
              }}
            >
              <option value="">Start from scratch</option>
              {COMMUNICATION_TEMPLATES.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>

          <CommunicationAudienceFields
            audienceType={audienceType}
            setAudienceType={setAudienceType}
            customers={customers}
            products={products}
            lists={lists}
            preOrderPages={preOrderPages}
            selectedProducts={selectedProducts}
            onToggleProduct={(id) =>
              setSelectedProducts((prev) =>
                prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
              )
            }
            initialCustomerId={
              draft?.audienceType === "customer" ? draft.audienceRefId : initialCustomerId
            }
            listId={listId}
            onListIdChange={setListId}
            initialMembers={initialListMembers}
          />

          {audienceCount !== null ? (
            <p className="text-sm text-[var(--muted)]">
              About <span className="font-semibold text-[var(--ink)]">{audienceCount}</span>{" "}
              recipient{audienceCount === 1 ? "" : "s"} right now
            </p>
          ) : null}

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Subject</span>
            <input
              name="subject"
              required
              maxLength={200}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className={field}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Preview text (inbox snippet)</span>
            <input
              name="previewText"
              maxLength={200}
              value={previewText}
              onChange={(e) => setPreviewText(e.target.value)}
              placeholder="Shows next to the subject in most inboxes"
              className={field}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Heading (optional)</span>
            <input
              name="heading"
              maxLength={200}
              value={heading}
              onChange={(e) => setHeading(e.target.value)}
              className={field}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Hero image URL (optional)</span>
            <input
              name="imageUrl"
              maxLength={500}
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://"
              className={field}
            />
          </label>
          <CommunicationRichTextEditor
            defaultValue={draft?.body ?? ""}
            onChange={setBody}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Button label (optional)</span>
              <input
                name="ctaLabel"
                placeholder="Shop now"
                value={ctaLabel}
                onChange={(e) => setCtaLabel(e.target.value)}
                className={field}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Button URL (optional)</span>
              <input
                name="ctaUrl"
                placeholder="https://"
                value={ctaUrl}
                onChange={(e) => setCtaUrl(e.target.value)}
                className={field}
              />
            </label>
          </div>
          {promotions.length > 0 ? (
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Attach discount (optional)</span>
              <select
                name="promotionId"
                value={promotionId}
                onChange={(e) => setPromotionId(e.target.value)}
                className={field}
              >
                <option value="">None</option>
                {promotions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.code ? ` (${p.code})` : ""}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Schedule send (optional)</span>
            <input
              type="datetime-local"
              name="scheduledAt"
              value={scheduledLocal}
              onChange={(e) => setScheduledLocal(e.target.value)}
              className={field}
            />
            <span className="text-xs text-[var(--muted)]">
              Leave blank to send now. Scheduled messages stay as drafts until the time arrives.
            </span>
          </label>

          {message ? <p className="text-sm text-[var(--warn)]">{message}</p> : null}

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={pending}
              formAction={runAction(saveCommunicationDraft)}
              className="rounded-lg border border-[var(--line)] bg-white px-4 py-3 text-sm font-semibold disabled:opacity-60"
            >
              {pending ? "Saving…" : "Save draft"}
            </button>
            <button
              type="submit"
              disabled={pending}
              formAction={runAction(sendCommunicationTest)}
              className="rounded-lg border border-[var(--line)] bg-white px-4 py-3 text-sm font-semibold disabled:opacity-60"
            >
              Send test to me
            </button>
            <button
              type="submit"
              disabled={pending}
              formAction={runAction(createAndSendCommunication)}
              className="rounded-lg bg-[var(--leaf)] px-4 py-3 text-sm font-semibold text-white disabled:opacity-60"
            >
              {pending
                ? "Working…"
                : scheduledLocal
                  ? "Schedule"
                  : audienceCount != null
                    ? `Send to ${audienceCount}`
                    : "Send"}
            </button>
          </div>
        </div>

        <aside className="lg:sticky lg:top-4">
          <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4">
            <CommunicationEmailPreview
              businessName={businessName}
              subject={subject}
              previewText={previewText}
              heading={heading}
              body={body}
              imageUrl={imageUrl}
              ctaLabel={ctaLabel}
              ctaUrl={ctaUrl}
            />
          </div>
        </aside>
      </div>
    </form>
  );
}
