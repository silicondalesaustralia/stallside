import { prisma } from "@/lib/prisma";
import {
  createDefaultDocument,
  documentFromLegacyFields,
  newBlockId,
  type EmailBrand,
  type EmailDocument,
} from "@/lib/communication/email-document";
import { withEmailBrand } from "@/lib/communication/email-brand";

export const ABANDONED_CART_KIND = "abandoned_cart";

export type SequenceStepInput = {
  delayMinutes: number;
  subject: string;
  previewText?: string | null;
  document?: EmailDocument | null;
  body?: string;
};

function defaultAbandonedDocument(shopUrl: string, siteBrand?: EmailBrand): EmailDocument {
  const doc = withEmailBrand(createDefaultDocument(), siteBrand ?? {});
  doc.blocks = [
    {
      id: newBlockId(),
      type: "hero",
      heading: "Still thinking it over?",
      subheading: "Your checkout was left open — grab your items before they go.",
      align: "left",
    },
    {
      id: newBlockId(),
      type: "text",
      html: "<p>You started an order but didn&apos;t finish paying. Here&apos;s what you left behind:</p>",
      align: "left",
    },
    {
      id: newBlockId(),
      type: "cart",
      imageSize: "md",
      align: "left",
      showTotal: true,
      showButton: true,
      buttonLabel: "Complete order",
    },
    {
      id: newBlockId(),
      type: "button",
      label: "Return to shop",
      url: shopUrl,
      align: "center",
    },
  ];
  return doc;
}

/** One abandoned-cart sequence per owner; creates a starter step when missing. */
export async function ensureAbandonedCartSequence(
  ownerId: string,
  shopUrl = "",
  siteBrand?: EmailBrand,
) {
  const existing = await prisma.emailSequence.findUnique({
    where: { ownerId_kind: { ownerId, kind: ABANDONED_CART_KIND } },
    include: { steps: { orderBy: { position: "asc" } } },
  });
  if (existing) return existing;

  const document = defaultAbandonedDocument(shopUrl, siteBrand);
  return prisma.emailSequence.create({
    data: {
      ownerId,
      kind: ABANDONED_CART_KIND,
      name: "Abandoned cart",
      enabled: false,
      steps: {
        create: [
          {
            position: 0,
            delayMinutes: 120,
            subject: "Still want these?",
            previewText: "Your checkout is waiting",
            document,
            body: "",
          },
        ],
      },
    },
    include: { steps: { orderBy: { position: "asc" } } },
  });
}

export async function listOwnerAbandonedCartSequences(ownerId: string) {
  return prisma.emailSequence.findMany({
    where: { ownerId, kind: ABANDONED_CART_KIND },
    include: { _count: { select: { steps: true } } },
    orderBy: { updatedAt: "desc" },
  });
}

export async function saveAbandonedCartSequence(input: {
  ownerId: string;
  sequenceId: string;
  name: string;
  enabled: boolean;
  steps: SequenceStepInput[];
}) {
  const seq = await prisma.emailSequence.findFirst({
    where: {
      id: input.sequenceId,
      ownerId: input.ownerId,
      kind: ABANDONED_CART_KIND,
    },
    select: { id: true },
  });
  if (!seq) return { error: "Sequence not found." };

  const steps = input.steps
    .map((s, i) => ({
      position: i,
      delayMinutes: Math.max(15, Math.min(60 * 24 * 14, Math.round(s.delayMinutes) || 120)),
      subject: s.subject.trim().slice(0, 200),
      previewText: s.previewText?.trim().slice(0, 200) || null,
      document: s.document ?? documentFromLegacyFields({ body: s.body || "<p></p>" }),
      body: (s.body ?? "").slice(0, 100_000),
    }))
    .filter((s) => s.subject.length > 0);
  if (steps.length === 0) return { error: "Add at least one email step." };

  await prisma.$transaction(async (tx) => {
    await tx.emailSequence.update({
      where: { id: seq.id },
      data: {
        name: input.name.trim().slice(0, 120) || "Abandoned cart",
        enabled: input.enabled,
      },
    });
    const keepPositions = steps.map((s) => s.position);
    await tx.emailSequenceStep.deleteMany({
      where: { sequenceId: seq.id, position: { notIn: keepPositions } },
    });
    for (const s of steps) {
      await tx.emailSequenceStep.upsert({
        where: {
          sequenceId_position: { sequenceId: seq.id, position: s.position },
        },
        create: {
          sequenceId: seq.id,
          position: s.position,
          delayMinutes: s.delayMinutes,
          subject: s.subject,
          previewText: s.previewText,
          document: s.document,
          body: s.body,
        },
        update: {
          delayMinutes: s.delayMinutes,
          subject: s.subject,
          previewText: s.previewText,
          document: s.document,
          body: s.body,
        },
      });
    }
  });

  return { ok: true as const };
}
