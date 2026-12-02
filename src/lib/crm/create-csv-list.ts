import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import { ensureCustomer } from "@/lib/catalogue/customers";
import { parseCustomerCsv } from "@/lib/crm/parse-customer-csv";
import {
  LIST_IMPORT_COMPLIANCE_STATEMENT,
  LIST_IMPORT_COMPLIANCE_VERSION,
  listImportComplianceAccepted,
} from "@/lib/crm/list-import-compliance";
import { rulesToJson, type SegmentRules } from "@/lib/crm/segments";

/** Import CSV contacts into a static list after compliance acceptance. */
export async function createCsvCustomerList(input: {
  ownerId: string;
  userId: string;
  formData: FormData;
}): Promise<{ error: string } | { ok: true }> {
  if (!listImportComplianceAccepted(input.formData)) {
    return {
      error: "Confirm you have permission to email these contacts before importing.",
    };
  }

  const name = String(input.formData.get("name") ?? "").trim().slice(0, 120);
  if (!name) return { error: "Name is required." };

  const parsed = parseCustomerCsv(String(input.formData.get("csv") ?? ""));
  if (parsed.error) return { error: parsed.error };

  const ids: string[] = [];
  for (const row of parsed.rows) {
    const customer = await ensureCustomer({
      ownerId: input.ownerId,
      email: row.email,
      name: row.name,
      phone: row.phone,
      source: "csv_list",
    });
    if (customer) ids.push(customer.id);
  }
  if (ids.length === 0) return { error: "Could not import any contacts." };

  const rules: SegmentRules = { staticCustomerIds: ids, requireEmail: true };
  const h = await headers();
  const ipAddress =
    h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
  const userAgent = h.get("user-agent")?.slice(0, 500) || null;

  await prisma.$transaction(async (tx) => {
    const segment = await tx.customerSegment.create({
      data: {
        ownerId: input.ownerId,
        name,
        description: `Imported ${ids.length} contacts from CSV`,
        presetKey: "csv",
        rules: rulesToJson(rules),
      },
      select: { id: true },
    });
    await tx.customerListImportAck.create({
      data: {
        ownerId: input.ownerId,
        userId: input.userId,
        segmentId: segment.id,
        version: LIST_IMPORT_COMPLIANCE_VERSION,
        statement: LIST_IMPORT_COMPLIANCE_STATEMENT,
        contactCount: ids.length,
        listName: name,
        ipAddress,
        userAgent,
      },
    });
  });

  return { ok: true };
}
