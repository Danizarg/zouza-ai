import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import type { z } from "zod";

/**
 * Real model access for Zouza — SERVER ONLY.
 *
 * This module is the only place in the codebase that talks to a model
 * provider. It is deliberately kept out of `lib/ai/service.ts` and
 * `lib/ai/suzi-assistant.ts`, which stay pure, deterministic and
 * client-safe so they can keep serving as fallbacks (and so no provider
 * SDK ever lands in the browser bundle — see CLAUDE.md §4).
 *
 * Two providers are supported and picked from whichever key is present, so
 * switching is an environment-variable change rather than a deploy:
 *
 *   OPENAI_API_KEY     -> OpenAI     (default model gpt-6-luna)
 *   ANTHROPIC_API_KEY  -> Anthropic  (default model claude-opus-5)
 *
 * Every entry point returns `null` instead of throwing. Callers pair a
 * `null` with the deterministic fallback, so a missing key, a rate limit,
 * or a provider outage degrades the experience rather than breaking the
 * flow.
 */

export type AiProvider = "openai" | "anthropic";

const DEFAULT_MODEL: Record<AiProvider, string> = {
  openai: "gpt-6-luna",
  anthropic: "claude-opus-5",
};

/** Chat should feel immediate; long-form generation can afford to think. */
export type Effort = "low" | "medium" | "high";

const REQUEST_TIMEOUT_MS = 45_000;

/**
 * Which provider to use. `ZOUZA_AI_PROVIDER` forces one; otherwise OpenAI
 * wins when both keys are set, since that is the cheaper default.
 */
export function getAiProvider(): AiProvider | null {
  const forced = process.env.ZOUZA_AI_PROVIDER?.trim().toLowerCase();
  if (forced === "openai") return process.env.OPENAI_API_KEY?.trim() ? "openai" : null;
  if (forced === "anthropic") return process.env.ANTHROPIC_API_KEY?.trim() ? "anthropic" : null;

  if (process.env.OPENAI_API_KEY?.trim()) return "openai";
  if (process.env.ANTHROPIC_API_KEY?.trim()) return "anthropic";
  return null;
}

/** The model actually in use, or null when no provider is configured. */
export function getAiModel(): string | null {
  const provider = getAiProvider();
  if (!provider) return null;
  return process.env.ZOUZA_AI_MODEL?.trim() || DEFAULT_MODEL[provider];
}

/**
 * True when a real model is reachable. `hasAiProvider()` in
 * `lib/ai/service.ts` re-exports this meaning for client-safe callers.
 */
export function isAiEnabled(): boolean {
  return getAiProvider() !== null;
}

let openaiClient: OpenAI | null = null;
let anthropicClient: Anthropic | null = null;

function getOpenAI(): OpenAI {
  if (!openaiClient) {
    openaiClient = new OpenAI({ maxRetries: 1, timeout: REQUEST_TIMEOUT_MS });
  }
  return openaiClient;
}

function getAnthropic(): Anthropic {
  if (!anthropicClient) {
    anthropicClient = new Anthropic({ maxRetries: 1, timeout: REQUEST_TIMEOUT_MS });
  }
  return anthropicClient;
}

function logFailure(label: string, error: unknown): void {
  if (error instanceof OpenAI.AuthenticationError || error instanceof Anthropic.AuthenticationError) {
    console.error(`[suzi:${label}] API key rejected — falling back.`);
  } else if (error instanceof OpenAI.RateLimitError || error instanceof Anthropic.RateLimitError) {
    console.warn(`[suzi:${label}] rate limited — falling back.`);
  } else if (error instanceof OpenAI.APIError) {
    console.error(`[suzi:${label}] OpenAI error ${error.status}: ${error.message}`);
  } else if (error instanceof Anthropic.APIError) {
    console.error(`[suzi:${label}] Anthropic error ${error.status}: ${error.message}`);
  } else {
    console.error(`[suzi:${label}] unexpected failure:`, error);
  }
}

/**
 * A reasoning model can spend its whole output budget thinking and return
 * nothing, which otherwise looks identical to "the model had no answer" —
 * we'd silently serve the deterministic fallback with no clue why. Say so.
 */
function warnIfIncomplete(
  label: string,
  status: string | undefined,
  reason: string | undefined,
): void {
  if (status !== "incomplete") return;
  if (reason === "max_output_tokens") {
    console.warn(
      `[suzi:${label}] hit max_output_tokens before answering — raise maxTokens or lower effort.`,
    );
  } else {
    console.warn(`[suzi:${label}] response incomplete (${reason ?? "unknown"}).`);
  }
}

export interface Turn {
  role: "user" | "assistant";
  content: string;
}

export interface ModelRequest {
  /** System prompt — Zouza's persona and rules. */
  system: string;
  messages: Turn[];
  /** Reasoning tokens count against this, so keep headroom above the answer. */
  maxTokens?: number;
  effort?: Effort;
}

/* ------------------------------------------------------------------ */
/* Free-text completion                                                */
/* ------------------------------------------------------------------ */

/** Returns `null` when unavailable, refused, or empty. */
export async function runText(request: ModelRequest): Promise<string | null> {
  const provider = getAiProvider();
  const model = getAiModel();
  if (!provider || !model) return null;

  const maxTokens = request.maxTokens ?? 8_000;
  const effort = request.effort ?? "low";

  try {
    if (provider === "openai") {
      const response = await getOpenAI().responses.create({
        model,
        instructions: request.system,
        input: request.messages,
        max_output_tokens: maxTokens,
        reasoning: { effort },
        // Matches the "keep it short" rule in the prompt — small models
        // follow an explicit parameter more reliably than prose.
        text: { verbosity: effort === "low" ? "low" : "medium" },
        // Zouza carries visitors' own words about where they want to live.
        // Don't leave that sitting in provider-side storage.
        store: false,
      });
      warnIfIncomplete("text", response.status, response.incomplete_details?.reason);
      return response.output_text?.trim() || null;
    }

    const response = await getAnthropic().messages.create({
      model,
      max_tokens: maxTokens,
      system: request.system,
      messages: request.messages,
      output_config: { effort },
    });

    if (response.stop_reason === "refusal") {
      console.warn(`[suzi:text] model declined — falling back.`);
      return null;
    }

    return (
      response.content
        .filter((block) => block.type === "text")
        .map((block) => block.text)
        .join("")
        .trim() || null
    );
  } catch (error) {
    logFailure("text", error);
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Schema-constrained completion                                       */
/* ------------------------------------------------------------------ */

export interface StructuredRequest<T> extends ModelRequest {
  schema: z.ZodType<T>;
  /** Schema name — required by OpenAI's structured outputs. */
  schemaName: string;
}

/**
 * The provider validates the response against `schema`, so a caller that
 * gets a non-null value gets a fully typed one.
 */
export async function runStructured<T>(
  request: StructuredRequest<T>,
): Promise<T | null> {
  const provider = getAiProvider();
  const model = getAiModel();
  if (!provider || !model) return null;

  const maxTokens = request.maxTokens ?? 16_000;
  const effort = request.effort ?? "medium";

  try {
    if (provider === "openai") {
      const response = await getOpenAI().responses.parse({
        model,
        instructions: request.system,
        input: request.messages,
        max_output_tokens: maxTokens,
        reasoning: { effort },
        text: { format: zodTextFormat(request.schema, request.schemaName) },
        store: false,
      });
      warnIfIncomplete("structured", response.status, response.incomplete_details?.reason);
      return response.output_parsed ?? null;
    }

    const response = await getAnthropic().messages.parse({
      model,
      max_tokens: maxTokens,
      system: request.system,
      messages: request.messages,
      output_config: {
        effort,
        format: zodOutputFormat(request.schema),
      },
    });

    if (response.stop_reason === "refusal") {
      console.warn(`[suzi:structured] model declined — falling back.`);
      return null;
    }

    // `parsed_output` is null when the response didn't satisfy the schema.
    return response.parsed_output ?? null;
  } catch (error) {
    logFailure("structured", error);
    return null;
  }
}

export interface VisionRequest<T> {
  system: string;
  text: string;
  /** data: or https: URLs, in order; the model refers to them by position. */
  images: string[];
  schema: z.ZodType<T>;
  schemaName: string;
  maxTokens?: number;
  /** "low" is enough to recognise a room; "high" for drawings and small print. */
  detail?: "low" | "high";
  /** A stronger model for one job (e.g. floor plans); the default model otherwise. */
  model?: string;
}

/**
 * Structured output from text plus images (low detail: room recognition, not fine print).
 * Same contract as runStructured: null on any failure, never throws.
 */
export async function runVisionStructured<T>(request: VisionRequest<T>): Promise<T | null> {
  const provider = getAiProvider();
  const model = request.model || getAiModel();
  if (!provider || !model || request.images.length === 0) return null;
  const maxTokens = request.maxTokens ?? 4_000;
  try {
    if (provider === "openai") {
      const response = await getOpenAI().responses.parse({
        model,
        instructions: request.system,
        input: [
          {
            role: "user",
            content: [
              { type: "input_text", text: request.text },
              ...request.images.map((url) => ({ type: "input_image" as const, image_url: url, detail: request.detail ?? ("low" as const) })),
            ],
          },
        ],
        max_output_tokens: maxTokens,
        reasoning: { effort: "low" },
        text: { format: zodTextFormat(request.schema, request.schemaName) },
        store: false,
      });
      warnIfIncomplete("vision", response.status, response.incomplete_details?.reason);
      return response.output_parsed ?? null;
    }

    const content = [
      ...request.images.map((url) => {
        const m = url.match(/^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/);
        return m
          ? { type: "image" as const, source: { type: "base64" as const, media_type: m[1] as "image/jpeg", data: m[2] } }
          : { type: "image" as const, source: { type: "url" as const, url } };
      }),
      { type: "text" as const, text: request.text },
    ];
    const response = await getAnthropic().messages.parse({
      model,
      max_tokens: maxTokens,
      system: request.system,
      messages: [{ role: "user", content }],
      output_config: { effort: "low", format: zodOutputFormat(request.schema) },
    });
    if (response.stop_reason === "refusal") return null;
    return response.parsed_output ?? null;
  } catch (error) {
    logFailure("vision", error);
    return null;
  }
}

/**
 * Edits one photo from a prompt (virtual staging, redesign) with OpenAI's image model.
 * Returns PNG bytes, or null when there is no OpenAI key or the call fails.
 * Model: ZOUZA_IMAGE_MODEL (default gpt-image-2.6-sunburst); quality: ZOUZA_IMAGE_QUALITY (default medium).
 */
export async function editImage(input: { image: Uint8Array; mime: string; prompt: string }): Promise<Uint8Array | null> {
  if (!process.env.OPENAI_API_KEY) return null;
  try {
    const { toFile } = await import("openai");
    const ext = input.mime === "image/png" ? "png" : input.mime === "image/webp" ? "webp" : "jpg";
    const quality = (process.env.ZOUZA_IMAGE_QUALITY as "low" | "medium" | "high" | undefined) || "medium";
    const response = await getOpenAI().images.edit({
      model: process.env.ZOUZA_IMAGE_MODEL || "gpt-image-2.6-sunburst",
      image: await toFile(Buffer.from(input.image), `photo.${ext}`, { type: input.mime }),
      prompt: input.prompt,
      quality,
      output_format: "png",
    });
    const encoded = response.data?.[0]?.b64_json;
    return encoded ? new Uint8Array(Buffer.from(encoded, "base64")) : null;
  } catch (error) {
    logFailure("image", error);
    return null;
  }
}
