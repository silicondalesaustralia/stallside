/** Versioned disclaimer for CSV list imports (bump when the text changes). */
export const LIST_IMPORT_COMPLIANCE_VERSION = "list-import-v1";

export const LIST_IMPORT_COMPLIANCE_STATEMENT =
  "I confirm that everyone on this list has given permission to receive marketing emails from my business, or that I otherwise have a lawful right to email them. I confirm this import and any emails I send comply with anti-spam and privacy laws that apply to me and to where these people live.";

export function listImportComplianceAccepted(formData: FormData): boolean {
  return formData.get("complianceAck") === "on";
}
