import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const revalidate = 3600;

const HEADERS = {
  "Content-Type": "text/plain; charset=utf-8",
  "Cache-Control": "public, max-age=3600",
};

/** Canonical llms.txt for AI search crawlers on the marketing host. */
export async function GET() {
  const body = await readFile(join(process.cwd(), "public/llms.txt"), "utf8");
  return new Response(body, { headers: HEADERS });
}
