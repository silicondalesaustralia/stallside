import { APP_NAME } from "@/lib/constants";
import {
  LEGAL_ADDRESS_LINE,
  LEGAL_EMAIL,
  LEGAL_ENTITY,
} from "@/lib/legal";

/** Designated agent and notice process for copyright complaints about user uploads. */
export default function DmcaContent() {
  return (
    <article className="prose-marketing space-y-8 text-[var(--ink)]">
      <section className="space-y-3">
        <h2 className="font-[family-name:var(--font-display)] text-xl font-bold text-[var(--field)]">
          Designated copyright agent
        </h2>
        <p className="text-[var(--muted)]">
          {LEGAL_ENTITY} ({APP_NAME}) hosts content uploaded by sellers (for example product
          photos, website assets, and social media). Notices of claimed copyright infringement
          should be sent to our designated agent:
        </p>
        <ul className="list-none space-y-1 pl-0 text-[var(--muted)]">
          <li>
            <span className="font-medium text-[var(--field)]">Agent:</span> Copyright Agent,{" "}
            {LEGAL_ENTITY}
          </li>
          <li>
            <span className="font-medium text-[var(--field)]">Email:</span>{" "}
            <a className="text-[var(--leaf-dark)] underline" href={`mailto:${LEGAL_EMAIL}`}>
              {LEGAL_EMAIL}
            </a>{" "}
            (subject line: DMCA Notice)
          </li>
          <li>
            <span className="font-medium text-[var(--field)]">Postal:</span> {LEGAL_ADDRESS_LINE}
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="font-[family-name:var(--font-display)] text-xl font-bold text-[var(--field)]">
          What to include
        </h2>
        <p className="text-[var(--muted)]">
          A valid notice should identify the copyrighted work, the material claimed to infringe
          (with a URL where possible), your contact details, a statement that you have a good-faith
          belief the use is not authorised, a statement under penalty of perjury that the
          information is accurate and that you are the owner or authorised to act, and your physical
          or electronic signature.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-[family-name:var(--font-display)] text-xl font-bold text-[var(--field)]">
          Counter-notice
        </h2>
        <p className="text-[var(--muted)]">
          If your content was removed and you believe that was a mistake, email {LEGAL_EMAIL} with
          a counter-notice describing the material, your contact details, and a statement that you
          consent to jurisdiction of an appropriate court. We may restore content after the
          statutory waiting period unless the complainant seeks a court order.
        </p>
      </section>
    </article>
  );
}
