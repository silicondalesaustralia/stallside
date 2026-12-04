"use client";

import { COMMUNICATION_TEMPLATES } from "@/lib/communication/templates";

type Saved = { id: string; name: string; subject: string; previewText: string | null };

const field = "rounded-lg border border-[var(--line)] bg-white px-3 py-2.5 text-sm";

export default function ComposerTemplateControls({
  templateKey,
  setTemplateKey,
  savedTemplates,
  onApplyBuiltin,
  onApplySaved,
  onSaveCurrent,
  onDeleteSaved,
  savePending,
}: {
  templateKey: string;
  setTemplateKey: (v: string) => void;
  savedTemplates: Saved[];
  onApplyBuiltin: (key: string) => void;
  onApplySaved: (id: string) => void;
  onSaveCurrent: () => void;
  onDeleteSaved: (id: string) => void;
  savePending: boolean;
}) {
  const savedId = templateKey.startsWith("saved:") ? templateKey.slice(6) : "";

  return (
    <div className="flex flex-col gap-2 text-sm">
      <span className="font-medium">Templates</span>
      <div className="flex flex-wrap gap-2">
        <select className={field} value={templateKey} onChange={(e) => setTemplateKey(e.target.value)}>
          <option value="">Blank / current layout</option>
          <optgroup label="Starters">
            {COMMUNICATION_TEMPLATES.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </optgroup>
          {savedTemplates.length > 0 ? (
            <optgroup label="Saved">
              {savedTemplates.map((t) => (
                <option key={t.id} value={`saved:${t.id}`}>
                  {t.name}
                </option>
              ))}
            </optgroup>
          ) : null}
        </select>
        <button
          type="button"
          className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-xs font-semibold hover:bg-[var(--wash)]"
          disabled={!templateKey}
          onClick={() => {
            if (templateKey.startsWith("saved:")) onApplySaved(templateKey.slice(6));
            else onApplyBuiltin(templateKey);
          }}
        >
          Apply
        </button>
        <button
          type="button"
          className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-xs font-semibold hover:bg-[var(--wash)] disabled:opacity-60"
          disabled={savePending}
          onClick={onSaveCurrent}
        >
          {savePending ? "Saving…" : "Save as template"}
        </button>
        {savedId ? (
          <button
            type="button"
            className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-xs font-semibold text-[var(--warn)] hover:bg-[var(--wash)]"
            onClick={() => onDeleteSaved(savedId)}
          >
            Delete saved
          </button>
        ) : null}
      </div>
      <p className="text-xs text-[var(--muted)]">
        Apply replaces the current blocks. Save keeps subject, preview and brand colours too.
      </p>
    </div>
  );
}
