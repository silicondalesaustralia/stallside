import type { NextRequest } from "next/server";
import { requireMobileOwner } from "@/lib/mobile/require-owner";
import { mobileError, mobileServerError } from "@/lib/mobile/http";

/** Guides moved to Skool; article payloads stay in lib/knowledge-base but are not served. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/mobile/v1/guides/[slug]">) {
  const guard = await requireMobileOwner(request);
  if (!guard.ok) return guard.response;
  try {
    await ctx.params;
    return mobileError(404, "Guides now live in the Vendl Skool community.");
  } catch (error) {
    return mobileServerError("Mobile guide failed", error);
  }
}
