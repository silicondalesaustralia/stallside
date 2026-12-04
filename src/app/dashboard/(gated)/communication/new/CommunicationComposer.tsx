"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import {
  createAndSendCommunication,
  deleteEmailTemplate,
  previewCommunicationAudience,
  saveCommunicationDraft,
  saveEmailTemplate,
  sendCommunicationTest,
} from "../actions";
import {
  createDefaultDocument,
  documentFromLegacyFields,
  parseEmailDocument,
  type EmailBrand,
  type EmailDocument,
} from "@/lib/communication/email-document";
import { withEmailBrand } from "@/lib/communication/email-brand-from-site";
import { COMMUNICATION_TEMPLATES, templateToDocument } from "@/lib/communication/templates";
import CommunicationAudienceFields from "./CommunicationAudienceFields";
import CommunicationEmailPreview from "./CommunicationEmailPreview";
import ComposerSplitPane from "./ComposerSplitPane";
import ComposerTemplateControls from "./ComposerTemplateControls";
import EmailBlockEditor from "./EmailBlockEditor";

type CustomerOpt = { id: string; name: string | null; email: string | null };
type ProductOpt = {
  id: string;
  name: string;
  imageUrl?: string | null;
  priceCents?: number;
  compareAtPriceCents?: number | null;
  currency?: string;
  href?: string;
};
type ListOpt = { id: string; name: string };
type PageOpt = { id: string; title: string };
type PromoOpt = { id: string; name: string; code: string | null };
type CategoryOpt = { id: string; title: string; imageUrl: string | null; href?: string };
type SavedTemplateOpt = {
  id: string;
  name: string;
  subject: string;
  previewText: string | null;
  document: EmailDocument;
};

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
  document?: unknown;
};

const field =
  "rounded-lg border border-[var(--line)] bg-white px-3 py-2.5 text-sm";

function initialDocument(draft: ComposerDraft | null | undefined, siteBrand: EmailBrand): EmailDocument {
  const fromJson = draft?.document ? parseEmailDocument(draft.document) : null;
  if (fromJson) return fromJson.brand ? fromJson : withEmailBrand(fromJson, siteBrand);
  if (draft?.body || draft?.heading || draft?.imageUrl || draft?.ctaLabel) {
    return withEmailBrand(documentFromLegacyFields(draft), siteBrand);
  }
  return withEmailBrand(createDefaultDocument(), siteBrand);
}

export default function CommunicationComposer({
  customers,
  products,
  lists,
  preOrderPages,
  promotions,
  categories,
  shopUrl,
  logoUrl = "",
  businessName,
  siteBrand,
  savedTemplates: initialSaved = [],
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
  categories: CategoryOpt[];
  shopUrl: string;
  logoUrl?: string;
  businessName: string;
  siteBrand: EmailBrand;
  savedTemplates?: SavedTemplateOpt[];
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
  const [promotionId, setPromotionId] = useState(draft?.promotionId ?? "");
  const [templateKey, setTemplateKey] = useState(draft?.templateKey ?? "");
  const [document, setDocument] = useState<EmailDocument>(() => initialDocument(draft, siteBrand));
  const [savedTemplates, setSavedTemplates] = useState(initialSaved);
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
  const [saveTplPending, startSaveTpl] = useTransition();

  const documentJson = useMemo(() => JSON.stringify(document), [document]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const el = globalThis.document.getElementById(
        "communication-composer",
      ) as HTMLFormElement | null;
      if (!el) return;
      void previewCommunicationAudience(new FormData(el)).then((r) => setAudienceCount(r.count));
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
      <input type="hidden" name="documentJson" value={documentJson} />
      <input type="hidden" name="templateKey" value={templateKey} />
      <input type="hidden" name="body" value="" />
      <input type="hidden" name="heading" value="" />
      <input type="hidden" name="ctaLabel" value="" />
      <input type="hidden" name="ctaUrl" value="" />
      <input type="hidden" name="imageUrl" value="" />

      <ComposerSplitPane
        editor={
          <div className="flex flex-col gap-4 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-5">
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
              <input name="subject" required maxLength={200} value={subject} onChange={(e) => setSubject(e.target.value)} className={field} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Preview text (inbox snippet)</span>
              <input name="previewText" maxLength={200} value={previewText} onChange={(e) => setPreviewText(e.target.value)} className={field} />
            </label>

            <ComposerTemplateControls
              templateKey={templateKey}
              setTemplateKey={setTemplateKey}
              savedTemplates={savedTemplates}
              savePending={saveTplPending}
              onApplyBuiltin={(key) => {
                const doc = withEmailBrand(templateToDocument(key, shopUrl), document.brand ?? siteBrand);
                setDocument(doc);
                const t = COMMUNICATION_TEMPLATES.find((x) => x.key === key);
                if (t) {
                  setSubject(t.subject);
                  setPreviewText(t.previewText);
                }
              }}
              onApplySaved={(id) => {
                const t = savedTemplates.find((x) => x.id === id);
                if (!t) return;
                setDocument(t.document);
                setSubject(t.subject);
                setPreviewText(t.previewText ?? "");
              }}
              onSaveCurrent={() => {
                const name = window.prompt("Template name");
                if (!name?.trim()) return;
                startSaveTpl(async () => {
                  const fd = new FormData();
                  fd.set("templateName", name.trim());
                  fd.set("subject", subject);
                  fd.set("previewText", previewText);
                  fd.set("documentJson", JSON.stringify(document));
                  const result = await saveEmailTemplate(fd);
                  if (result && "error" in result && result.error) {
                    setMessage(result.error);
                    return;
                  }
                  if (result && "id" in result) {
                    setSavedTemplates((prev) => [
                      {
                        id: result.id,
                        name: name.trim(),
                        subject,
                        previewText: previewText || null,
                        document,
                      },
                      ...prev,
                    ]);
                    setTemplateKey(`saved:${result.id}`);
                    setMessage("Template saved.");
                  }
                });
              }}
              onDeleteSaved={(id) => {
                if (!confirm("Delete this saved template?")) return;
                startSaveTpl(async () => {
                  const result = await deleteEmailTemplate(id);
                  if (result?.error) {
                    setMessage(result.error);
                    return;
                  }
                  setSavedTemplates((prev) => prev.filter((t) => t.id !== id));
                  if (templateKey === `saved:${id}`) setTemplateKey("");
                });
              }}
            />

            <EmailBlockEditor
              document={document}
              onChange={setDocument}
              products={products}
              categories={categories}
              shopUrl={shopUrl}
              logoUrl={logoUrl}
              siteBrand={siteBrand}
            />

            {promotions.length > 0 ? (
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium">Attach discount (optional)</span>
                <select name="promotionId" value={promotionId} onChange={(e) => setPromotionId(e.target.value)} className={field}>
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
              <input type="datetime-local" name="scheduledAt" value={scheduledLocal} onChange={(e) => setScheduledLocal(e.target.value)} className={field} />
            </label>

            {message ? <p className="text-sm text-[var(--warn)]">{message}</p> : null}

            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={pending} formAction={runAction(saveCommunicationDraft)} className="rounded-lg border border-[var(--line)] bg-white px-4 py-3 text-sm font-semibold disabled:opacity-60">
                {pending ? "Saving…" : "Save draft"}
              </button>
              <button type="submit" disabled={pending} formAction={runAction(sendCommunicationTest)} className="rounded-lg border border-[var(--line)] bg-white px-4 py-3 text-sm font-semibold disabled:opacity-60">
                Send test to me
              </button>
              <button type="submit" disabled={pending} formAction={runAction(createAndSendCommunication)} className="rounded-lg bg-[var(--leaf)] px-4 py-3 text-sm font-semibold text-white disabled:opacity-60">
                {pending ? "Working…" : scheduledLocal ? "Schedule" : audienceCount != null ? `Send to ${audienceCount}` : "Send"}
              </button>
            </div>
          </div>
        }
        preview={
          <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4">
            <CommunicationEmailPreview
              document={document}
              businessName={businessName}
              subject={subject}
              previewText={previewText}
              shopUrl={shopUrl}
              products={products}
            />
          </div>
        }
      />
    </form>
  );
}
