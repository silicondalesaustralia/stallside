import {
  BakersIcon,
  CarParkIcon,
  FarmStallsIcon,
  FirewoodIcon,
  FlowersIcon,
  FridgeIcon,
} from "@/components/UseCaseIcons";

const CASES = [
  {
    title: "Bakers & microbakers",
    subtitle: "Pre-orders, subscriptions, bake-day lists",
    Icon: BakersIcon,
  },
  {
    title: "Farm stalls",
    subtitle: "Eggs, veg, honey, jam — stall or boxes",
    Icon: FarmStallsIcon,
  },
  {
    title: "Firewood & hay",
    subtitle: "Roadside stacks & pre-order loads",
    Icon: FirewoodIcon,
  },
  {
    title: "Flowers & plants",
    subtitle: "Driveway buckets",
    Icon: FlowersIcon,
  },
  {
    title: "Honesty car parks",
    subtitle: "Scan the sign, pay the fee",
    Icon: CarParkIcon,
  },
  {
    title: "Community fridges",
    subtitle: "Track what's left",
    Icon: FridgeIcon,
  },
] as const;

export default function UseCaseGrid() {
  return (
    <section id="use-cases" className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-6 sm:py-12">
      <div className="relative mb-6">
        <div
          aria-hidden
          className="absolute left-0 top-0 size-8 border-l-2 border-t-2 border-[var(--field)]/35"
          style={{ borderTopLeftRadius: 8 }}
        />
        <h2 className="pl-3 font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight text-[var(--field)] sm:text-4xl">
          What it works for
        </h2>
        <p className="mt-3 max-w-2xl pl-3 text-base text-[var(--muted)]">
          Stall QR checkout, plus pre-orders and subscriptions when you sell ahead
          of a collection day or run a regular box.
        </p>
      </div>

      <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        {CASES.map(({ title, subtitle, Icon }) => (
          <li
            key={title}
            className="flex h-full flex-col rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-[var(--pad-md)] transition-[border-color] duration-150 ease-out hover:border-[var(--leaf)]"
          >
            <Icon />
            <h3 className="mt-2.5 text-sm font-medium text-[var(--ink)]">{title}</h3>
            <p className="mt-0.5 text-xs text-[var(--muted)]">{subtitle}</p>
          </li>
        ))}
      </ul>

      <p className="mt-8 text-center text-sm text-[var(--muted)]">
        Unattended stalls, bake days, and recurring boxes — Vendl works.
      </p>
    </section>
  );
}
