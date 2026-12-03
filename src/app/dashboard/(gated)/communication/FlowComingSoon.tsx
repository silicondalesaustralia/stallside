const STEPS = [
  {
    title: "Build a custom path",
    body: "Chain emails for welcome, win-back, restock follow-ups, or any journey you invent.",
  },
  {
    title: "Start linear",
    body: "Steps send one after another on a delay. Branching and triggers come later.",
  },
  {
    title: "Reuse your email builder",
    body: "Same blocks, brand colours and product cards you already use for broadcasts.",
  },
] as const;

export default function FlowComingSoon() {
  return (
    <section className="dash-card flex flex-col gap-4 px-5 py-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">Coming soon</p>
        <h2 className="mt-1 text-lg font-semibold">Flow sequences</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Custom multi-step email journeys beyond a one-off broadcast or abandoned cart reminder.
        </p>
      </div>
      <ol className="grid gap-3 sm:grid-cols-3">
        {STEPS.map((step, i) => (
          <li key={step.title} className="rounded-lg bg-[var(--wash)] p-4">
            <p className="text-sm font-semibold">
              {i + 1}. {step.title}
            </p>
            <p className="mt-1 text-sm text-[var(--muted)]">{step.body}</p>
          </li>
        ))}
      </ol>
      <p className="text-sm text-[var(--muted)]">
        For now, use Broadcast for one-off sends and Abandoned cart for unpaid checkout reminders.
      </p>
    </section>
  );
}
