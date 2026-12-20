import type { Metadata } from "next";
import ContactForm from "@/app/contact/ContactForm";
import JsonLd from "@/components/JsonLd";
import MarketingPageShell from "@/components/MarketingPageShell";
import { APP_NAME } from "@/lib/constants";
import {
  LEGAL_ADDRESS_LINE,
  LEGAL_EMAIL,
  LEGAL_ENTITY,
} from "@/lib/legal";
import { contactSubjectFromParam } from "@/lib/contact-subjects";
import { HOME_HEADING_FONT } from "@/components/home/home-styles";
import { marketingPageGraphSchema } from "@/lib/schema";

const title = "Contact";
const description = `Contact ${APP_NAME} with questions about QR checkout for farm stands, pricing, or your account.`;

export async function generateMetadata(): Promise<Metadata> {
  const { marketingMetadata } = await import("@/lib/marketing-cms/load");
  return marketingMetadata("/contact", { title, description });
}

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<{ subject?: string }>;
}) {
  const params = await searchParams;
  const defaultSubject = contactSubjectFromParam(params.subject);

  return (
    <MarketingPageShell>
      <JsonLd
        data={marketingPageGraphSchema({
          path: "/contact",
          name: `${title} · ${APP_NAME}`,
          description,
          type: "ContactPage",
        })}
      />
      <main className="mx-auto w-full max-w-2xl px-6 py-16">
        <h1 className={`${HOME_HEADING_FONT} text-[36px] leading-[1.08] text-[var(--field)] sm:text-[44px]`}>
          Contact us
        </h1>
        <p className="mt-4 text-[var(--muted)]">
          Send a message and we&apos;ll reply by email. For account or billing issues, include
          the email you use to sign in.
        </p>

        <div className="mt-10">
          <ContactForm defaultSubject={defaultSubject} />
        </div>

        <aside className="mt-12 space-y-2 border-t border-[var(--line)] pt-8 text-sm text-[var(--muted)]">
          <p className="font-medium text-[var(--ink)]">{LEGAL_ENTITY}</p>
          <p>{LEGAL_ADDRESS_LINE}</p>
          <p>
            <a className="text-[var(--leaf-dark)] underline" href={`mailto:${LEGAL_EMAIL}`}>
              {LEGAL_EMAIL}
            </a>
          </p>
        </aside>
      </main>
    </MarketingPageShell>
  );
}
