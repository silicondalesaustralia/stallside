import type { JurisdictionRecord } from "@/lib/jurisdictions/types";
import type { SourceEntry } from "@/lib/jurisdictions/primitives";

const FIELD_LABELS: Record<string, string> = {
  "law.key_section": "Legislation",
  "law.statute": "Legislation",
  "scope.licence_exemptions": "Licence exemptions",
  "scope.applies_to_charitable": "Charitable food sales",
  "scope.primary_production_carve_out": "Primary production",
  "scope.commodity_scheme_regulator": "Commodity scheme regulator",
  "gate.penalty_max_individual_units": "Penalties",
  "gate.mechanism": "How to apply or notify",
  "gate.type": "Registration or notification",
  "gate.portal_url": "Application portal",
  "gate.statement_of_trade_required": "Statement of trade",
  "gate.fee_notes": "Fees",
  "gate.regulator_determined_by": "Who regulates the business",
  "gate.transferable": "Transferring a registration",
  "meta.regulator_page_last_updated": "Regulator guidance",
  "contact.council_count": "Find your council",
  "contact.council_directory_url": "Council directory",
  "contact.phone": "Regulator contact",
  "training.fss_trigger": "Food safety supervisor",
  "labelling.required_elements": "Labelling",
  "premises.inspection_frequency_basis": "Inspections",
  "money.gst_threshold": "GST registration",
  gate: "How to apply or notify",
  law: "Legislation",
  labelling: "Labelling",
  contact: "Regulator contact",
  classification: "Classification",
  channels: "Where you can sell",
  food_safety_management: "Food safety management",
};

function hostnameLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Source";
  }
}

/** Human source name. Never returns the internal field key. */
export function sourceLabel(record: JurisdictionRecord, source: SourceEntry): string {
  if (source.url === record.law.statute_url) return record.law.statute;
  const mapped = FIELD_LABELS[source.field];
  if (mapped) return mapped;
  return hostnameLabel(source.url);
}
