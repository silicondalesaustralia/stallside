import { APP_NAME } from "@/lib/constants";

/** Required 18+ affirmation for COPPA-safe account creation. */
export default function AgeConfirmField({
  className = "flex items-start gap-2.5 text-sm text-[var(--muted)]",
}: {
  className?: string;
}) {
  return (
    <label className={className}>
      <input
        type="checkbox"
        name="ageConfirmed"
        value="1"
        required
        className="mt-1 size-4 shrink-0 rounded border-[var(--line)]"
      />
      <span>
        I confirm I am 18 or older. {APP_NAME} is for adult business users, not children.
      </span>
    </label>
  );
}
