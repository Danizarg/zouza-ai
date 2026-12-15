import "server-only";

import OpenAI from "openai";

export interface Verdict {
  checked: boolean;
  allowed: boolean;
  categories: string[];
}

/**
 * OpenAI's moderation model (free) on one image, given as a data: or https: URL.
 * `checked: false` means no verdict (no key, or the service failed): publishing
 * goes on, and reports catch what slips through.
 */
export async function moderateImage(imageUrl: string): Promise<Verdict> {
  const unchecked: Verdict = { checked: false, allowed: true, categories: [] };
  if (!process.env.OPENAI_API_KEY) return unchecked;
  try {
    const result = await new OpenAI({ maxRetries: 1, timeout: 20_000 }).moderations.create({
      model: process.env.ZOUZA_MODERATION_MODEL || "omni-moderation-latest",
      input: [{ type: "image_url", image_url: { url: imageUrl } }],
    });
    const verdict = result.results[0];
    if (!verdict) return unchecked;
    const categories = Object.entries(verdict.categories)
      .filter(([, hit]) => hit)
      .map(([name]) => name);
    return { checked: true, allowed: !verdict.flagged, categories };
  } catch (e) {
    console.warn("[photos/moderate] failed", e);
    return unchecked;
  }
}
