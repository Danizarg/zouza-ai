/**
 * Shrinks a photo before it is uploaded. BROWSER ONLY.
 * Phones take 3-8 MB pictures; a listing needs about 1600 pixels on the long edge,
 * which is sharp on any screen and about a tenth of the size. WebP where this
 * browser can write it, JPEG otherwise. Anything this browser can't draw is sent as it is.
 */
export const MAX_PHOTO_EDGE = 1600;

export async function shrinkPhoto(file: File): Promise<File> {
  try {
    const image = await createImageBitmap(file);
    const scale = Math.min(1, MAX_PHOTO_EDGE / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();

    let blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", 0.8));
    // Safari can't write WebP and hands back a PNG instead.
    if (!blob || blob.type !== "image/webp") blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.82));
    if (!blob || (scale === 1 && blob.size >= file.size)) return file;
    const ext = blob.type === "image/webp" ? "webp" : "jpg";
    return new File([blob], `photo.${ext}`, { type: blob.type });
  } catch {
    return file;
  }
}
