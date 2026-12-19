import { HOME_EYEBROW, HOME_H2, HOME_WRAP } from "@/components/home/home-styles";

export default function FounderStory() {
  return (
    <section className={`${HOME_WRAP} py-14 md:py-16`}>
      <p className={HOME_EYEBROW}>
        Built by Jono &amp; Jono - two Aussie producers. Every Free and Pro account includes
        access to our Skool community.
      </p>
      <h2 className={`${HOME_H2} max-w-3xl`}>
        It started with a customer asking us to put some aside.
      </h2>
      <p className="mt-4 max-w-2xl text-base leading-relaxed text-[var(--muted)] sm:text-lg">
        An egg customer asked for a weekly reservation. That simple request became a
        subscription - and one of the reasons we built Vendl.
      </p>
      <p className="mt-4 text-sm font-semibold text-[var(--field)]">The Vendl team</p>
    </section>
  );
}
