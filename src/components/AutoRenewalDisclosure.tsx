/** California auto-renewal style disclosure — place immediately above the pay/subscribe CTA. */
export default function AutoRenewalDisclosure({
  amountLabel,
  intervalLabel,
  cancelHint = "Cancel anytime from the manage link we email you; access continues until the end of the paid period.",
  className = "text-xs leading-relaxed text-[var(--muted)]",
}: {
  /** e.g. "$29.00" or "A$49.00/mo" */
  amountLabel: string;
  /** e.g. "month" or "year" or "weekly" */
  intervalLabel: string;
  cancelHint?: string;
  className?: string;
}) {
  return (
    <p className={className}>
      You will be charged {amountLabel} every {intervalLabel}. This subscription renews automatically
      until you cancel. {cancelHint}
    </p>
  );
}
