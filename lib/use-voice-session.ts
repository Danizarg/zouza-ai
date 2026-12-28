"use client";

import { useClientSnapshot } from "@/lib/use-client-snapshot";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * A voice session in the browser. Opening it asks for the microphone once and keeps it open, so
 * the person can talk over several turns without clicking again. Mute pauses capture; closing the
 * session (or leaving the page) stops the microphone completely.
 *
 * Speech becomes text with the browser's own recognition (Chrome, Edge, Safari). The same
 * microphone stream feeds an analyser, so the animation shows the person's real input level.
 */

interface RecognitionResult {
  isFinal: boolean;
  0: { transcript: string };
}
interface RecognitionEvent extends Event {
  resultIndex: number;
  results: ArrayLike<RecognitionResult>;
}
interface Recognition extends EventTarget {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: RecognitionEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: Event & { error?: string }) => void) | null;
  start: () => void;
  abort: () => void;
}

function recognitionConstructor(): (new () => Recognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const supportedNow = () => recognitionConstructor() !== null && Boolean(navigator.mediaDevices?.getUserMedia);

/** Recognition wants a region. */
const SPEECH_LANG: Record<string, string> = {
  en: "en-US", es: "es-ES", ca: "ca-ES", de: "de-DE", fr: "fr-FR", it: "it-IT", pt: "pt-PT", nl: "nl-NL", pl: "pl-PL",
  sv: "sv-SE", da: "da-DK", nb: "nb-NO", fi: "fi-FI", cs: "cs-CZ", ro: "ro-RO", el: "el-GR", ru: "ru-RU", uk: "uk-UA",
  tr: "tr-TR", ar: "ar-SA", fa: "fa-IR", hi: "hi-IN", zh: "zh-CN", ja: "ja-JP", ko: "ko-KR",
};

export type VoiceStatus = "closed" | "opening" | "listening" | "muted" | "denied" | "error";

export function useVoiceSession(options: { locale: string; onUtterance: (text: string) => void; onInterim?: (text: string) => void }) {
  const supported = useClientSnapshot(supportedNow, false);
  const [status, setStatus] = useState<VoiceStatus>("closed");
  /** Bumps on open and close, so callbacks of an older session know they are stale. */
  const session = useRef(0);
  const stream = useRef<MediaStream | null>(null);
  const context = useRef<AudioContext | null>(null);
  const analyser = useRef<AnalyserNode | null>(null);
  const recognition = useRef<Recognition | null>(null);
  const muted = useRef(false);
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  /** Everything off: the browser's recording indicator goes away. */
  const release = useCallback(() => {
    session.current += 1;
    const r = recognition.current;
    recognition.current = null;
    if (r) {
      r.onend = null;
      r.onresult = null;
      r.onerror = null;
      r.abort();
    }
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    analyser.current = null;
    void context.current?.close().catch(() => {});
    context.current = null;
    muted.current = false;
  }, []);

  const close = useCallback(() => {
    release();
    setStatus("closed");
  }, [release]);

  const listen = useCallback((id: number) => {
    const Ctor = recognitionConstructor();
    if (!Ctor || id !== session.current) return;
    const r = new Ctor();
    r.lang = SPEECH_LANG[latest.current.locale] ?? "en-US";
    r.interimResults = true;
    r.continuous = true;
    let failures = 0;
    r.onresult = (e) => {
      if (id !== session.current || muted.current) return;
      failures = 0;
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const text = e.results[i][0].transcript.trim();
        if (!text) continue;
        if (e.results[i].isFinal) latest.current.onUtterance(text);
        else interim += `${interim ? " " : ""}${text}`;
      }
      latest.current.onInterim?.(interim);
    };
    r.onerror = (e) => {
      if (id !== session.current) return;
      // Silence and our own abort() are part of a session; anything else counts as a failure.
      if (e.error === "no-speech" || e.error === "aborted") return;
      failures += 1;
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        release();
        setStatus("denied");
      } else if (failures >= 4) {
        release();
        setStatus("error");
      }
    };
    // Browsers end recognition after a pause. The session goes on, so start again.
    r.onend = () => {
      if (id !== session.current || muted.current || recognition.current !== r) return;
      window.setTimeout(() => {
        if (id !== session.current || muted.current || recognition.current !== r) return;
        try {
          r.start();
        } catch {
          // already started
        }
      }, 200 + failures * 600);
    };
    recognition.current = r;
    try {
      r.start();
    } catch {
      // already started
    }
  }, [release]);

  const open = useCallback(async () => {
    release();
    const id = session.current;
    setStatus("opening");
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (id !== session.current) {
        // Closed while the permission prompt was up: let go of the microphone at once.
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = media;
      const ctx = new AudioContext();
      context.current = ctx;
      void ctx.resume().catch(() => {});
      const node = ctx.createAnalyser();
      node.fftSize = 512;
      node.smoothingTimeConstant = 0.6;
      ctx.createMediaStreamSource(media).connect(node);
      analyser.current = node;
      setStatus("listening");
      listen(id);
    } catch (e) {
      if (id !== session.current) return;
      release();
      setStatus(e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError") ? "denied" : "error");
    }
  }, [listen, release]);

  const setMuted = useCallback((next: boolean) => {
    if (!stream.current) return;
    muted.current = next;
    stream.current.getAudioTracks().forEach((track) => {
      track.enabled = !next;
    });
    if (next) {
      const r = recognition.current;
      recognition.current = null;
      r?.abort();
      latest.current.onInterim?.("");
      setStatus("muted");
    } else {
      setStatus("listening");
      listen(session.current);
    }
  }, [listen]);

  /** The current input level in `bands` frequency bands, 0 to 1. Zeros when muted or closed. */
  const readLevels = useCallback((bands: number): number[] => {
    const node = analyser.current;
    if (!node || muted.current) return Array(bands).fill(0);
    const data = new Uint8Array(node.frequencyBinCount);
    node.getByteFrequencyData(data);
    // Speech lives in roughly the first quarter of the spectrum.
    const top = Math.max(bands, Math.floor(data.length / 4));
    return Array.from({ length: bands }, (_, b) => {
      const from = Math.floor((b * top) / bands);
      const to = Math.max(from + 1, Math.floor(((b + 1) * top) / bands));
      let sum = 0;
      for (let i = from; i < to; i++) sum += data[i];
      return Math.min(1, sum / (to - from) / 190);
    });
  }, []);

  useEffect(() => {
    window.addEventListener("pagehide", release);
    return () => {
      window.removeEventListener("pagehide", release);
      release();
    };
  }, [release]);

  return { supported, status, active: status === "listening" || status === "muted", open, close, setMuted, readLevels };
}
