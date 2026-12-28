import { checkListingAction } from "@/app/actions";
import { draftSchema, toFacts } from "@/lib/ai/app-draft";
import { json } from "@/lib/suza/http";
import { z } from "zod";

/**
 * POST /api/suzi/check — the app's door to the AI second look at a listing draft.
 *   JSON { draft, language }. Answers { questions }: follow-up questions for the owner, never answers.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const parsed = z.object({ draft: draftSchema, language: z.string().max(5).default("en") }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: "Invalid request." }, 400);
  return json({ questions: await checkListingAction(toFacts(parsed.data.draft), parsed.data.language) });
}
