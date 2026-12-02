/** Resize/crop to 1200×600 cover for email heroes. Returns a JPEG File. */
export async function prepareHeroImage(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const W = 1200;
  const H = 600;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;

  const scale = Math.max(W / bitmap.width, H / bitmap.height);
  const dw = bitmap.width * scale;
  const dh = bitmap.height * scale;
  const dx = (W - dw) / 2;
  const dy = (H - dh) / 2;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(bitmap, dx, dy, dw, dh);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.85),
  );
  if (!blob) return file;
  const name = file.name.replace(/\.\w+$/, "") || "hero";
  return new File([blob], `${name}-1200x600.jpg`, { type: "image/jpeg" });
}
