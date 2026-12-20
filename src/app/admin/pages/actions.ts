"use server";

import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/session";
import {
  createCustomMarketingPage,
  MarketingCmsError,
  setMarketingPageStatus,
  updateMarketingPage,
} from "@/lib/marketing-cms/writes";

function fail(path: string, error: unknown): never {
  const message = error instanceof Error ? error.message : "Could not save page";
  redirect(`${path}?error=${encodeURIComponent(message)}`);
}

export async function saveMarketingPageAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const path = String(formData.get("path") ?? "");
  const copyRaw = String(formData.get("copyJson") ?? "").trim();
  let copy: unknown;
  if (copyRaw) {
    try {
      copy = JSON.parse(copyRaw) as unknown;
    } catch {
      fail(`/admin/pages/${id}`, "Copy JSON is invalid");
    }
  }
  try {
    await updateMarketingPage({
      path,
      title: String(formData.get("title") ?? ""),
      seoTitle: String(formData.get("seoTitle") ?? ""),
      seoDescription: String(formData.get("seoDescription") ?? ""),
      bodyHtml: String(formData.get("bodyHtml") ?? ""),
      copy,
      noindex: formData.get("noindex") === "on",
    });
  } catch (error) {
    fail(`/admin/pages/${id}`, error);
  }
  redirect(`/admin/pages/${id}?saved=1`);
}

export async function createMarketingPageAction(formData: FormData) {
  await requireAdmin();
  try {
    const page = await createCustomMarketingPage({
      path: String(formData.get("path") ?? ""),
      title: String(formData.get("title") ?? ""),
      seoTitle: String(formData.get("seoTitle") ?? ""),
      seoDescription: String(formData.get("seoDescription") ?? ""),
      bodyHtml: String(formData.get("bodyHtml") ?? ""),
    });
    redirect(`/admin/pages/${page.id}?saved=1`);
  } catch (error) {
    fail("/admin/pages", error instanceof MarketingCmsError ? error : error);
  }
}

export async function setMarketingPageStatusAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const path = String(formData.get("path") ?? "");
  const status = formData.get("status") === "PUBLISHED" ? "PUBLISHED" : "DRAFT";
  try {
    await setMarketingPageStatus(path, status);
  } catch (error) {
    fail(`/admin/pages/${id}`, error);
  }
  redirect(`/admin/pages/${id}?saved=1`);
}
