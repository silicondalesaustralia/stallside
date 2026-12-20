"use server";

import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/session";
import { updatePlatformSeo } from "@/lib/marketing-cms/writes";

function lines(formData: FormData, key: string): string[] {
  return String(formData.get(key) ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

export async function savePlatformSeoAction(formData: FormData) {
  await requireAdmin();
  await updatePlatformSeo({
    robotsAllow: lines(formData, "robotsAllow"),
    robotsDisallow: lines(formData, "robotsDisallow"),
    sitemapExtraPaths: lines(formData, "sitemapExtraPaths"),
    sitemapExcludePaths: lines(formData, "sitemapExcludePaths"),
  });
  redirect("/admin/seo?saved=1");
}
