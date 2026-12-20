import { revalidatePath } from "next/cache";
import { GallerySource, GalleryStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

function revalidateGallery() {
  revalidatePath("/admin/gallery");
  revalidatePath("/testimonials-and-gallery");
}

export async function setAdminGalleryStatus(id: string, status: GalleryStatus) {
  const row = await prisma.galleryStand.update({ where: { id }, data: { status } });
  revalidateGallery();
  return { id: row.id, status: row.status };
}

export async function deleteAdminGalleryStand(id: string) {
  await prisma.galleryStand.delete({ where: { id } });
  revalidateGallery();
  return { ok: true, id };
}

export async function addAdminGalleryStand(input: {
  displayName: string;
  location: string;
  imageUrl: string;
  caption?: string;
  sortOrder?: number;
}) {
  if (input.displayName.trim().length < 2 || input.location.trim().length < 2) {
    throw new Error("Name and location are required.");
  }
  if (!input.imageUrl.trim()) throw new Error("imageUrl is required");
  const row = await prisma.galleryStand.create({
    data: {
      displayName: input.displayName.trim(),
      location: input.location.trim(),
      caption: input.caption?.trim() || null,
      imageUrl: input.imageUrl.trim(),
      source: GallerySource.ADMIN,
      status: GalleryStatus.APPROVED,
      sortOrder: input.sortOrder ?? 100,
    },
  });
  revalidateGallery();
  return { id: row.id, displayName: row.displayName };
}
