export default function DashboardGreeting({
  standName,
}: {
  standName: string;
}) {
  const now = new Date();
  const when = now.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  return (
    <div>
      <h1 className="font-[family-name:var(--font-display)] text-[30px] font-semibold leading-tight tracking-tight text-[var(--field)]">
        Dashboard
      </h1>
      <p className="mt-1 text-sm text-[var(--muted)]">
        {standName} · {when}
      </p>
    </div>
  );
}
