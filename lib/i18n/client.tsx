"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { loadMessages } from "./messages/index.ts";
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  isLocale,
  isRtl,
  resolveLocale,
  translate,
  type Locale,
  type Params,
  type Translate,
} from "./core.ts";

/**
 * The visitor's interface language on the website. Stored in a cookie (so a future server render
 * can read it) and mirrored in localStorage; first visit follows the browser's languages.
 *
 * Languages load on demand. The server always renders English and the browser switches after hydration (no hydration
 * mismatch, no dynamic rendering of every page). Owners' own words are never translated here.
 */
const listeners = new Set<() => void>();
/** What people see now. Changes only once that language's texts have arrived. */
let current: Locale = DEFAULT_LOCALE;
let started = false;

function readCookie(): string | null {
  const m = document.cookie.match(new RegExp(`(?:^|; )${LOCALE_COOKIE}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

function preferred(): Locale {
  let stored: string | null = null;
  try {
    stored = readCookie() ?? window.localStorage.getItem(LOCALE_COOKIE);
  } catch {
    stored = null;
  }
  return isLocale(stored) ? stored : resolveLocale(navigator.languages ?? [navigator.language]);
}

/** The latest choice, so a slow download can't override a newer one. */
let wanted: Locale = DEFAULT_LOCALE;
async function show(locale: Locale) {
  wanted = locale;
  const ready = await loadMessages(locale);
  if (!ready || wanted !== locale || current === locale) return;
  current = locale;
  listeners.forEach((l) => l());
}

export function setLocale(locale: Locale) {
  if (!isLocale(locale)) return;
  document.cookie = `${LOCALE_COOKIE}=${encodeURIComponent(locale)}; path=/; max-age=31536000; samesite=lax`;
  try {
    window.localStorage.setItem(LOCALE_COOKIE, locale);
  } catch {
    // private mode: the cookie still works
  }
  void show(locale);
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  if (!started) {
    started = true;
    void show(preferred());
  }
  return () => {
    listeners.delete(cb);
  };
}

export function useLocale(): Locale {
  return useSyncExternalStore(subscribe, () => current, () => DEFAULT_LOCALE);
}

export function useT(): Translate {
  const locale = useLocale();
  return useCallback((key: string, params?: Params) => translate(locale, key, params), [locale]);
}

/** Keeps <html lang dir> in step with the chosen language (right-to-left for Arabic and Persian). */
export function LocaleDocumentSync() {
  const locale = useLocale();
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = isRtl(locale) ? "rtl" : "ltr";
  }, [locale]);
  return null;
}
