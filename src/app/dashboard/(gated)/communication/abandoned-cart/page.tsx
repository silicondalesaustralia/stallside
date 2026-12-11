import Link from "next/link";
import { requireOwner } from "@/lib/session";
import { ensureAbandonedCartSequence } from "@/lib/communication/abandoned-cart-sequence";
import { loadComposeOptions } from "@/lib/communication/load";
import AbandonedCartEditor from "./AbandonedCartEditor";

export default async function AbandonedCartPage() {
  const { owner } = await requireOwner();
  const opts = await loadComposeOptions(owner.id);
  const sequence = await ensureAbandonedCartSequence(owner.id, opts.shopUrl, opts.siteBrand);

  return (
    <main className="flex flex-col gap-6">
      <div>
        <p className="text-sm text-[var(--muted)]">
          <Link href="/dashboard/communication?kind=abandoned-cart" className="underline">
            Abandoned cart
          </Link>
        </p>
        <h1 className="mt-1 font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight">
          Abandoned cart sequence
        </h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Emails shoppers who started checkout and left without paying. Same email builder as
          broadcasts. Turn the sequence on when you&apos;re ready.
        </p>
      </div>
      <AbandonedCartEditor
        sequenceId={sequence.id}
        name={sequence.name}
        enabled={sequence.enabled}
        shopUrl={opts.shopUrl}
        logoUrl={opts.logoUrl}
        businessName={owner.businessName}
        siteBrand={opts.siteBrand}
        products={opts.products}
        categories={opts.categories}
        steps={sequence.steps.map((s) => ({
          id: s.id,
          delayMinutes: s.delayMinutes,
          subject: s.subject,
          previewText: s.previewText,
          body: s.body,
          document: s.document,
        }))}
      />
    </main>
  );
}
