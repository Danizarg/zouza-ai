import { generateListingAction } from "@/app/actions";
import { draftSchema, toFacts } from "@/lib/ai/app-draft";
import { NextResponse } from "next/server";
import { z } from "zod";

/**
 * POST /api/suzi/generate — listing generation for the Zouza mobile app.
 *
 * The app's listing builder collects a `ListingDraftInput` (its own shape:
 * camelCase, see lib/ai/app-draft.ts). It is mapped onto the web's
 * `ListingFacts` here and handed to the same `generateListingAction` the
 * website's wizard uses, budget and fallback included. The response is the
 * web `GeneratedListingContent`; the app merges it over its local template.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "Expected a JSON body." }, { status: 400 });
  }

  const parsed = z.object({ draft: draftSchema }).safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const content = await generateListingAction(toFacts(parsed.data.draft));
  return NextResponse.json(content, { headers: { "cache-control": "no-store" } });
}
