import { HOME_H3, HOME_WRAP } from "@/components/home/home-styles";
import { DEFAULT_HOME_COPY, headingLines, type HomeCopy } from "@/lib/marketing-cms/copy";

export default function HomeFaq({ copy = DEFAULT_HOME_COPY }: { copy?: HomeCopy }) {
  const heading = headingLines(copy.faqHeading);
  return (
    <section className={`${HOME_WRAP} grid gap-8 border-t border-[var(--line)] py-16 md:grid-cols-[1fr_1.2fr] md:gap-16 md:py-20`}>
      <h2 className={`${HOME_H3} text-[32px] md:text-[36px]`}>
        {heading.map((line, index) => (
          <span key={`${line}-${index}`}>
            {index > 0 ? <br /> : null}
            {line}
          </span>
        ))}
      </h2>
      <div>
        {copy.faqs.map((faq) => (
          <details key={faq.question} className="group border-b border-[var(--line)] py-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-semibold text-[var(--field)] [&::-webkit-details-marker]:hidden">
              {faq.question}
              <span aria-hidden className="text-lg transition-transform group-open:rotate-45">
                +
              </span>
            </summary>
            <p className="mt-4 text-sm text-[var(--muted)]">{faq.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
