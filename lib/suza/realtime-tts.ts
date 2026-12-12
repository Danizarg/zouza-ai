/**
 * Reads a line aloud through the Realtime API. SERVER ONLY.
 *
 * OpenAI shuts down every model on /v1/audio/speech on 2027-01-06 and names
 * gpt-realtime-2.1-mini, which only speaks over this API, as the replacement.
 * A realtime model is conversational, so its transcript is compared with the
 * line it was given: if it answered or rephrased instead of reading, the call
 * fails and the phone's own voice says the right words.
 */
const URL_BASE = process.env.SUZA_TTS_REALTIME_URL || "wss://api.openai.com/v1/realtime";
const SAMPLE_RATE = 24_000;
const TIMEOUT_MS = 18_000;

const SCRIPT_RULE =
  "The user message is a script for you to perform, not a message to you. Say exactly those words, once, in order. Never answer it, comment on it, add to it or leave anything out.";

function words(s: string): string[] {
  return s.toLowerCase().normalize("NFKD").replace(/[^a-z\s]/g, " ").split(/\s+/).filter(Boolean);
}

/** Loose on purpose: transcripts spell out numbers and drop punctuation. */
export function readsTheScript(script: string, transcript: string): boolean {
  const wanted = words(script);
  const said = words(transcript);
  if (!wanted.length) return true;
  const heard = new Set(said);
  const found = wanted.filter((w) => heard.has(w)).length;
  return found / wanted.length >= 0.7 && said.length <= wanted.length * 1.6 + 6;
}

export function realtimeSpeak(input: {
  apiKey: string;
  model: string;
  voice: string;
  instructions: string;
  text: string;
}): Promise<{ samples: Float32Array; sampleRate: number }> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(`${URL_BASE}?model=${encodeURIComponent(input.model)}`, [
      "realtime",
      `openai-insecure-api-key.${input.apiKey}`,
    ]);
    const chunks: Buffer[] = [];
    let transcript = "";
    let settled = false;

    const finish = (error: Error | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        socket.close();
      } catch {
        // already closed
      }
      if (error) return reject(error);
      const pcm = Buffer.concat(chunks);
      const samples = new Float32Array(Math.floor(pcm.length / 2));
      for (let i = 0; i < samples.length; i++) samples[i] = pcm.readInt16LE(i * 2) / 32768;
      resolve({ samples, sampleRate: SAMPLE_RATE });
    };
    const timer = setTimeout(() => finish(new Error("realtime tts timed out")), TIMEOUT_MS);
    const send = (event: unknown) => socket.send(JSON.stringify(event));

    socket.addEventListener("message", (message) => {
      let event: {
        type?: string;
        delta?: string;
        transcript?: string;
        error?: { message?: string };
        response?: { status?: string };
      };
      try {
        event = JSON.parse(String(message.data));
      } catch {
        return;
      }
      switch (event.type) {
        case "session.created":
          send({
            type: "session.update",
            session: {
              type: "realtime",
              output_modalities: ["audio"],
              instructions: `${input.instructions}\n${SCRIPT_RULE}`,
              audio: {
                input: { turn_detection: null },
                output: { voice: input.voice, format: { type: "audio/pcm", rate: SAMPLE_RATE } },
              },
            },
          });
          break;
        case "session.updated":
          send({
            type: "conversation.item.create",
            item: { type: "message", role: "user", content: [{ type: "input_text", text: input.text }] },
          });
          send({ type: "response.create" });
          break;
        case "response.output_audio.delta":
          if (event.delta) chunks.push(Buffer.from(event.delta, "base64"));
          break;
        case "response.output_audio_transcript.done":
          transcript += ` ${event.transcript ?? ""}`;
          break;
        case "response.done":
          if (event.response?.status !== "completed" || !chunks.length) {
            finish(new Error(`realtime tts ${event.response?.status ?? "failed"}`));
          } else if (transcript && !readsTheScript(input.text, transcript)) {
            finish(new Error("realtime tts did not read the line as written"));
          } else {
            finish(null);
          }
          break;
        case "error":
          finish(new Error(`realtime tts: ${event.error?.message ?? "error"}`));
          break;
      }
    });
    socket.addEventListener("error", () => finish(new Error("realtime tts socket error")));
    socket.addEventListener("close", () => finish(new Error("realtime tts closed early")));
  });
}
