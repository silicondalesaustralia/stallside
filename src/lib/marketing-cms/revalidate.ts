import { revalidatePath } from "next/cache";

export function revalidateMarketing(path?: string) {
  if (path) revalidatePath(path);
  revalidatePath("/robots.txt");
  revalidatePath("/sitemap.xml");
}
