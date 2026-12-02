"use server";

import { requireOwnerWrite } from "@/lib/session";
import { uploadMediaLibraryAsset } from "@/lib/media-library/upload";

/** Upload an email hero/image into the media library; returns a public HTTPS URL. */
export async function uploadEmailImage(
  formData: FormData,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const { owner } = await requireOwnerWrite();
  try {
    const file = formData.get("image");
    if (!(file instanceof File) || file.size === 0) {
      return { ok: false, error: "Choose an image first." };
    }
    const result = await uploadMediaLibraryAsset(owner.id, file);
    if (!result.ok) return { ok: false, error: result.error };
    return { ok: true, url: result.asset.url };
  } catch (err) {
    console.error("[email image upload]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Upload failed." };
  }
}
