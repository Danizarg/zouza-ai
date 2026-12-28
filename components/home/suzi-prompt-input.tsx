"use client";

import { LiveWaveform } from "@/components/motion/live-waveform";
import { useLocale, useT } from "@/lib/i18n/client";
import { useVoiceSession } from "@/lib/use-voice-session";
import { cn } from "@/lib/utils";
import { ArrowUp, Mic, MicOff, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface SuziPromptInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (text: string) => void;
  /** A finished spoken phrase, when it should be handled differently from typed text. */
  onSpoken?: (text: string) => void;
  disabled?: boolean;
  placeholder?: string;
  /** Mobile/touch devices lead with voice; desktop leads with typing. */
  micFirst?: boolean;
  className?: string;
}

/**
 * The Zouza conversation entry point — not a search bar. Supports typing and
 * a voice session: one tap opens the microphone and it stays open across
 * turns, each finished phrase is sent by itself, and mute and end are always
 * in view. Mic-forward on touch, keyboard-forward with a mouse/trackpad.
 */
export function SuziPromptInput({
  value,
  onChange,
  onSubmit,
  onSpoken = onSubmit,
  disabled,
  placeholder,
  micFirst = false,
  className,
}: SuziPromptInputProps) {
  const t = useT();
  const locale = useLocale();
  const [interim, setInterim] = useState("");
  /** Said while Zouza was still answering: sent as soon as she is ready. */
  const waiting = useRef<string[]>([]);
  const voice = useVoiceSession({
    locale,
    onInterim: setInterim,
    onUtterance: (text) => {
      setInterim("");
      if (disabled) waiting.current.push(text);
      else onSpoken(text);
    },
  });

  useEffect(() => {
    if (disabled || waiting.current.length === 0) return;
    onSpoken(waiting.current.splice(0).join(" "));
  }, [disabled, onSpoken]);

  const listening = voice.status === "listening";
  const shown = voice.active && interim ? interim : value;
  const problem = voice.status === "denied" ? t("voice.denied") : voice.status === "error" ? t("voice.error") : null;

  // Mic and send are the most-tapped controls on the site: 44px on touch
  // (WCAG 2.2 target size), 36px with a mouse to keep the desktop density.
  const controlSize = micFirst ? "h-11 w-11" : "h-9 w-9 pointer-coarse:h-11 pointer-coarse:w-11";

  return (
    <div className="w-full">
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(value);
      }}
      className={cn(
        "flex items-center gap-2 rounded-lg border border-border bg-white px-2 transition-shadow duration-300 focus-within:border-brand-500",
        micFirst ? "py-1.5" : "py-2 pointer-coarse:py-1.5",
        listening && "border-brand-400 ring-[3px] ring-brand-500/15",
        className,
      )}
    >
      {voice.supported && !voice.active ? (
        <button
          type="button"
          onClick={() => void voice.open()}
          disabled={voice.status === "opening"}
          aria-label={t("voice.start")}
          title={t("voice.start")}
          className={cn(
            "flex shrink-0 items-center justify-center rounded-lg transition-colors cursor-pointer disabled:opacity-60",
            controlSize,
            micFirst ? "bg-brand-500 text-white hover:bg-brand-600" : "bg-paper-2 text-ink-2 hover:bg-brand-100",
          )}
        >
          <Mic className="h-4 w-4" aria-hidden />
        </button>
      ) : null}

      {voice.active ? (
        <div className="flex shrink-0 items-center gap-1.5" role="group" aria-label={t("voice.session")}>
          <button
            type="button"
            onClick={() => voice.setMuted(listening)}
            aria-pressed={!listening}
            className={cn(
              "flex h-11 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors cursor-pointer",
              listening ? "bg-brand-500 text-white hover:bg-brand-600" : "border border-border-strong bg-white text-ink",
            )}
          >
            {listening ? <Mic className="h-4 w-4" aria-hidden /> : <MicOff className="h-4 w-4" aria-hidden />}
            {t(listening ? "voice.mute" : "voice.unmute")}
          </button>
          <LiveWaveform readLevels={voice.readLevels} className={listening ? "text-brand-500" : "text-faint"} />
          <button
            type="button"
            onClick={voice.close}
            aria-label={t("voice.end")}
            title={t("voice.end")}
            className="flex h-11 w-9 shrink-0 items-center justify-center rounded-lg text-ink-2 hover:bg-paper-2 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      ) : null}

      <input
        value={shown}
        onChange={(e) => onChange(e.target.value)}
        placeholder={listening ? t("voice.listening") : voice.status === "muted" ? t("voice.muted") : (placeholder ?? t("chat.speakOrType"))}
        disabled={disabled}
        aria-label={t("chat.tellZouza")}
        className="min-w-0 flex-1 bg-transparent px-2 py-1 text-sm text-ink placeholder:text-muted-2 disabled:opacity-50"
      />

      <button
        type="submit"
        disabled={disabled || !value.trim()}
        aria-label={t("chat.send")}
        className={cn(
          "flex shrink-0 items-center justify-center rounded-lg bg-brand-900 text-paper disabled:opacity-40 cursor-pointer",
          controlSize,
        )}
      >
        <ArrowUp className="h-4 w-4" aria-hidden />
      </button>
    </form>
    <p role="status" className={problem ? "mt-2 text-sm text-danger" : "sr-only"}>
      {problem ?? (listening ? t("voice.listening") : voice.status === "muted" ? t("voice.muted") : "")}
    </p>
    </div>
  );
}
