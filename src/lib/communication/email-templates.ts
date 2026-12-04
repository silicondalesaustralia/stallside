import { prisma } from "@/lib/prisma";
import { parseEmailDocument, type EmailDocument } from "./email-document";

export type SavedEmailTemplate = {
  id: string;
  name: string;
  subject: string;
  previewText: string | null;
  document: EmailDocument;
  updatedAt: Date;
};

export async function listOwnerEmailTemplates(ownerId: string): Promise<SavedEmailTemplate[]> {
  const rows = await prisma.emailTemplate.findMany({
    where: { ownerId },
    orderBy: { updatedAt: "desc" },
    take: 50,
  });
  return rows.flatMap((r) => {
    const document = parseEmailDocument(r.document);
    if (!document) return [];
    return [
      {
        id: r.id,
        name: r.name,
        subject: r.subject,
        previewText: r.previewText,
        document,
        updatedAt: r.updatedAt,
      },
    ];
  });
}

export async function saveOwnerEmailTemplate(input: {
  ownerId: string;
  name: string;
  subject: string;
  previewText?: string | null;
  document: EmailDocument;
}): Promise<{ error: string } | { id: string }> {
  const name = input.name.trim().slice(0, 80);
  if (!name) return { error: "Name is required." };
  const row = await prisma.emailTemplate.create({
    data: {
      ownerId: input.ownerId,
      name,
      subject: input.subject.trim().slice(0, 200),
      previewText: input.previewText?.trim().slice(0, 200) || null,
      document: input.document,
    },
    select: { id: true },
  });
  return { id: row.id };
}

export async function deleteOwnerEmailTemplate(ownerId: string, templateId: string) {
  const result = await prisma.emailTemplate.deleteMany({
    where: { id: templateId, ownerId },
  });
  return result.count > 0;
}
