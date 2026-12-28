"use client";

import { useT } from "@/lib/i18n/client";
import { motion } from "framer-motion";
import { X } from "lucide-react";

/**
 * The small proactive greeting next to the collapsed avatar — one nudge,
 * dismissible. role="status" so it is announced politely when it appears.
 */
export function SuziGreetingBubble({
  text,
  onOpen,
  onDismiss,
}: {
  text: string;
  onOpen: () => void;
  onDismiss: () => void;
}) {
  const t = useT();
  return (
    <motion.div
      role="status"
      initial={{ opacity: 0, y: 8, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.25 }}
      className="relative max-w-[240px] rounded-xl rounded-ee-md border border-border bg-white py-3 pe-10 ps-3.5 text-sm leading-snug text-ink-2 shadow-card pointer-coarse:pe-12"
    >
      <button
        type="button"
        onClick={onDismiss}
        aria-label={t("chat.dismiss")}
        className="absolute top-0 end-0 flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors hover:text-ink-2 cursor-pointer pointer-coarse:h-11 pointer-coarse:w-11"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
      <button type="button" onClick={onOpen} className="cursor-pointer rounded-md text-start">
        {text}
      </button>
    </motion.div>
  );
}
