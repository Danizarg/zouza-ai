import { en } from "./en.ts";
import { enSite } from "./en-site.ts";

/**
 * The texts known right now. English is always here; another language is added by loadMessages()
 * when someone chooses it, so nobody downloads languages they don't read.
 */
export const MESSAGES: Record<string, Record<string, string>> = {
  en: { ...en, ...enSite },
};

type Load = () => Promise<{ default: Record<string, string> }>;
/** One file per language. Machine-translated: have a native speaker review them before launch. */
const LOADERS: Record<string, Load> = {
  es: () => import("./locales/es.json"),
  ca: () => import("./locales/ca.json"),
  de: () => import("./locales/de.json"),
  fr: () => import("./locales/fr.json"),
  it: () => import("./locales/it.json"),
  pt: () => import("./locales/pt.json"),
  nl: () => import("./locales/nl.json"),
  pl: () => import("./locales/pl.json"),
  sv: () => import("./locales/sv.json"),
  da: () => import("./locales/da.json"),
  nb: () => import("./locales/nb.json"),
  fi: () => import("./locales/fi.json"),
  cs: () => import("./locales/cs.json"),
  ro: () => import("./locales/ro.json"),
  el: () => import("./locales/el.json"),
  ru: () => import("./locales/ru.json"),
  uk: () => import("./locales/uk.json"),
  tr: () => import("./locales/tr.json"),
  ar: () => import("./locales/ar.json"),
  fa: () => import("./locales/fa.json"),
  hi: () => import("./locales/hi.json"),
  zh: () => import("./locales/zh.json"),
  ja: () => import("./locales/ja.json"),
  ko: () => import("./locales/ko.json"),
};

/** Makes a language available to translate(). False when its file can't be fetched. */
export async function loadMessages(locale: string): Promise<boolean> {
  if (MESSAGES[locale]) return true;
  const load = LOADERS[locale];
  if (!load) return false;
  try {
    MESSAGES[locale] = (await load()).default;
    return true;
  } catch {
    return false;
  }
}
