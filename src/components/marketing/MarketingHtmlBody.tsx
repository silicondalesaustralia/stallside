import { HOME_HEADING_FONT } from "@/components/home/home-styles";

export default function MarketingHtmlBody({
  title,
  html,
}: {
  title: string;
  html: string;
}) {
  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-16">
      <h1 className={`${HOME_HEADING_FONT} text-[36px] leading-[1.08] text-[var(--field)] sm:text-[44px]`}>
        {title}
      </h1>
      <div
        className="prose mt-8 max-w-none text-[var(--muted)]"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </main>
  );
}
