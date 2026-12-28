/**
 * Asks /api/photos/classify what each photo shows, then orders the gallery (browser only).
 * When there is no model, no sign-in or no network, photos keep the owner's upload order.
 */
import { orderPhotos, suggestCover, type PhotoCategory } from "./listing-details.ts";

/** A small JPEG of an image, as a data: URL, for classification (about 384 px on the long side). */
export async function thumbnail(source: Blob | string, size = 384): Promise<string | null> {
  try {
    const url = typeof source === "string" ? source : URL.createObjectURL(source);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = url;
    await img.decode();
    const scale = Math.min(1, size / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
    if (typeof source !== "string") URL.revokeObjectURL(url);
    return canvas.toDataURL("image/jpeg", 0.7);
  } catch {
    return null;
  }
}

/** Categories for each image (null where unknown), or all null if classification isn't available. */
export async function classify(images: string[]): Promise<(PhotoCategory | null)[]> {
  const none = images.map(() => null);
  if (images.length === 0) return none;
  try {
    const res = await fetch("/api/photos/classify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ images }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) return none;
    const { categories } = (await res.json()) as { categories?: (PhotoCategory | null)[] };
    return categories?.length === images.length ? categories : none;
  } catch {
    return none;
  }
}

/**
 * Labels the photos that don't have a category yet and returns them in gallery order, with a
 * suggested cover when the owner hasn't picked one.
 */
export async function sortPhotos<T extends { category?: string | null; cover?: boolean }>(
  photos: T[],
  imageOf: (p: T) => Blob | string,
): Promise<T[]> {
  const todo = photos.map((p, i) => ({ p, i })).filter(({ p }) => p.category === undefined);
  if (todo.length > 0) {
    const thumbs = await Promise.all(todo.map(({ p }) => thumbnail(imageOf(p))));
    const sendable = todo.filter((_, k) => thumbs[k]);
    const labels = await classify(thumbs.filter((t): t is string => Boolean(t)));
    const byIndex = new Map<number, PhotoCategory | null>(todo.map(({ i }) => [i, null]));
    sendable.forEach(({ i }, k) => byIndex.set(i, labels[k] ?? null));
    photos = photos.map((p, i) => (byIndex.has(i) ? { ...p, category: byIndex.get(i) ?? null } : p));
  }
  const ordered = orderPhotos(photos);
  if (!ordered.some((p) => p.cover) && ordered.length > 0) {
    const c = suggestCover(ordered);
    return ordered.map((p, i) => ({ ...p, cover: i === c }));
  }
  return ordered;
}
