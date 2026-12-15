/**
 * Asks /api/photos/screen about a photo before it is published. BROWSER ONLY.
 * False only when the service says no; a check that can't run lets the photo
 * through. The photo is shrunk first: the check needs no more, and large
 * originals are over the request limit.
 */
const MAX_EDGE = 1024;
const MAX_BYTES = 4 * 1024 * 1024;

async function shrink(file: File): Promise<Blob> {
  try {
    const image = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.8));
    return blob ?? file;
  } catch {
    return file; // a format this browser can't draw
  }
}

export async function photoIsAllowed(file: File): Promise<boolean> {
  const small = await shrink(file);
  if (small.size > MAX_BYTES) return true;
  const form = new FormData();
  form.append("photo", small, "photo.jpg");
  try {
    const res = await fetch("/api/photos/screen", { method: "POST", body: form, signal: AbortSignal.timeout(25_000) });
    if (!res.ok) return true;
    return ((await res.json()) as { allowed?: boolean }).allowed !== false;
  } catch {
    return true;
  }
}
