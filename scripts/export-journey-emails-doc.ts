/**
 * Export Free / recovery / Pro journey emails to an HTML file (Word-openable .doc via textutil).
 * Usage: npx tsx scripts/export-journey-emails-doc.ts [out.html]
 */
import "dotenv/config";
import { writeFileSync } from "node:fs";
import { appBaseUrl } from "../src/lib/app-url";
import {
  FREE_JOURNEY,
  PRO_JOURNEY,
  RECOVERY_JOURNEY,
} from "../src/lib/lifecycle-emails/journeys/catalog";
import { renderJourneyEmail } from "../src/lib/lifecycle-emails/journeys/render";
import type { Block, JourneyEmail } from "../src/lib/lifecycle-emails/journeys/types";

const out = process.argv[2] ?? "docs/journey-emails-review.html";
const base = appBaseUrl();

function blockPlain(block: Block): string {
  if (typeof block === "string") return block;
  if ("button" in block) return "[CTA button]";
  if ("extraButtons" in block) return "[Extra CTA buttons]";
  if ("dfy" in block) return block.dfy.map(blockPlain).join("\n");
  const prefix = block.ordered ? "1. " : "• ";
  return block.list.map((item) => `${prefix}${item}`).join("\n");
}

function emailSection(journey: string, email: JourneyEmail): string {
  const href = (path: string) =>
    /^https?:\/\//.test(path) ? path : `${base}${path}`;
  const cta =
    email.cta == null
      ? "Reply to email"
      : [
          `${email.cta.label} → ${href(email.cta.path)}`,
          ...(email.extraCtas ?? []).map((extra) => `${extra.label} → ${href(extra.path)}`),
        ].join("; ");
  const flags = [
    email.skipWhen ? `skipWhen: ${email.skipWhen}` : null,
    email.requiresDfy ? "requiresDfy (LIFECYCLE_DFY_LIVE=1)" : null,
  ]
    .filter(Boolean)
    .join("; ");
  const plain = email.body.map(blockPlain).join("\n\n");
  const html = renderJourneyEmail(email, { name: "Sam", currency: "AUD", dfyLive: true });
  return `
    <hr style="margin:48px 0;border:none;border-top:2px solid #ccc" />
    <h2>${journey} · Day ${email.day} · <code>${email.key}</code></h2>
    <p><strong>Subject:</strong> ${email.subject}</p>
    <p><strong>CTA:</strong> ${cta}</p>
    ${flags ? `<p><strong>Gates:</strong> ${flags}</p>` : ""}
    <h3>Plain text</h3>
    <pre style="white-space:pre-wrap;font-family:system-ui,sans-serif;background:#f7f7f5;padding:16px;border-radius:8px">${plain
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")}</pre>
    <h3>Rendered preview</h3>
    <div style="border:1px solid #ddd;padding:16px;border-radius:8px;background:#fff">${html}</div>
  `;
}

function journeyBlock(title: string, emails: JourneyEmail[]): string {
  return `
    <h1>${title}</h1>
    <p>${emails.length} emails. Days are after signup (Free / Recovery) or after Pro start (Pro). Cron: daily 09:00 UTC.</p>
    ${emails.map((e) => emailSection(title, e)).join("\n")}
  `;
}

const doc = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Vendl journey emails — review</title>
  <style>
    body { font-family: Georgia, serif; max-width: 720px; margin: 24px auto; padding: 0 16px; color: #182C1B; line-height: 1.45; }
    code { font-size: 0.9em; }
    h1 { font-size: 1.6rem; margin-top: 2.5rem; }
  </style>
</head>
<body>
  <h1>Vendl lifecycle journeys (v2)</h1>
  <p>Generated for review and testing. App base URL: <strong>${base}</strong>.</p>
  <p>Free journey runs when the owner has ≥1 product. Recovery runs when they have none yet. Pro runs after Pro activation.</p>
  ${journeyBlock("Free", FREE_JOURNEY)}
  ${journeyBlock("Recovery", RECOVERY_JOURNEY)}
  ${journeyBlock("Pro", PRO_JOURNEY)}
</body>
</html>
`;

writeFileSync(out, doc, "utf8");
console.log(`Wrote ${out}`);
