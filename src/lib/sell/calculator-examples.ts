import examplesJson from "./calculator-examples.json";

export type CalculatorBatchLine = {
  label: string;
  value: number;
};

export type CalculatorExample = {
  saleUnit: string;
  saleUnitPlural: string;
  saleableYield: number;
  examplePrice: number;
  batchLines: CalculatorBatchLine[];
  packagingLabel: string;
  packagingPerUnit: number;
  source: "audit-csv" | "audit-csv-adjusted";
};

export const CALCULATOR_EXAMPLES = examplesJson as Record<string, CalculatorExample>;

export function getCalculatorExample(slug: string): CalculatorExample {
  const example = CALCULATOR_EXAMPLES[slug];
  if (!example) {
    throw new Error(`Missing calculator example for /sell/${slug}`);
  }
  return example;
}

export function exampleBatchLabel(example: {
  saleableYield: number;
  saleUnit: string;
  saleUnitPlural: string;
}): string {
  return `Example figures · ${example.saleableYield} ${
    example.saleableYield === 1 ? example.saleUnit : example.saleUnitPlural
  }`;
}

export function saleUnitPluralFor(slug: string, saleUnit: string): string {
  return CALCULATOR_EXAMPLES[slug]?.saleUnitPlural ?? `${saleUnit}s`;
}
