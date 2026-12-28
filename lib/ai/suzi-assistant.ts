import { answerAgentQuestion, chatRespond } from "@/lib/ai/service";
import type { Listing } from "@/lib/types";

/**
 * Mock AI service for the global Zouza avatar assistant (site-wide guide,
 * distinct from the per-property chat in lib/ai/service.ts, which this
 * module reuses when a listing is in context). Deterministic and
 * keyword-based — no API key required. Swap `getSuziResponse` for a real
 * model call once a provider is connected; the { text, navigation } return
 * shape can stay the same.
 */

export interface SuziContext {
  route: string;
  listing?: Listing | null;
}

export interface QuickAction {
  label: string;
  /** Clicking sends this as a user message. */
  prompt?: string;
  /** Clicking navigates instead of chatting. */
  href?: string;
}

export interface NavigationIntent {
  href: string;
  label: string;
}

/* Every text here is a message key: the panel shows it in the visitor's language. */
const GLOBAL_QUICK_ACTIONS: QuickAction[] = [
  { label: "chat.findAHome", href: "/ai-search" },
  { label: "chat.listMyProperty", href: "/list-with-ai" },
  { label: "chat.compareHomes", href: "/explore" },
  { label: "chat.contactSupport", href: "/contact" },
];

const PAGE_QUICK_ACTIONS: Record<string, QuickAction[]> = {
  "/": GLOBAL_QUICK_ACTIONS,
  "/explore": [
    { label: "chat.findAHome", href: "/ai-search" },
    { label: "chat.homesUnder900000", prompt: "chat.findHomesUnder900000" },
    { label: "chat.seaViewProperties", prompt: "chat.showMeSeaViewProperties" },
  ],
  "/ai-search": [
    { label: "chat.investmentProperties", prompt: "chat.findInvestmentProperties" },
    { label: "chat.3BedNearTheBeach", prompt: "chat.findA3BedroomRentalNearThe" },
    { label: "chat.explainTheseResults", prompt: "chat.explainTheseResults" },
  ],
  "/list-with-ai": [
    { label: "chat.uploadPhotos", href: "/list-with-ai" },
    { label: "chat.estimateMyValue", prompt: "chat.estimateMyPropertyValue" },
    { label: "chat.writeABetterDescription", prompt: "chat.writeABetterDescription" },
  ],
  "/pricing": [
    { label: "chat.explainTheFees", prompt: "chat.explainTheFees" },
    { label: "chat.anyHiddenCosts", prompt: "chat.areThereHiddenCosts" },
  ],
  "/contact": [
    { label: "chat.speakToSupport", prompt: "chat.iWantToSpeakToSupport" },
    { label: "chat.listMyProperty", href: "/list-with-ai" },
  ],
};

const PROPERTY_QUICK_ACTIONS: QuickAction[] = [
  { label: "chat.askAboutFees", prompt: "chat.areThereCommunityFees" },
  { label: "chat.distanceToBeach", prompt: "chat.howFarIsItFromTheBeach" },
  { label: "chat.requestViewing", prompt: "chat.canIBookAViewing" },
  { label: "chat.isItAvailable", prompt: "chat.isItStillAvailable" },
];

const PAGE_SUGGESTIONS: Record<string, string[]> = {
  "/": [
    "chat.helpMeFindAHome",
    "chat.iWantToSellMyProperty",
    "chat.createMyListingFromPhotos",
    "chat.explainHowZouzaWorks",
  ],
  "/explore": ["chat.findHomesUnder900000", "chat.showMeSeaViewProperties"],
  "/ai-search": [
    "chat.imMovingFromGermanyToMarbella",
    "chat.findInvestmentProperties",
    "chat.findA3BedroomRentalNearThe",
  ],
  "/list-with-ai": ["chat.helpMeCreateMyListing", "chat.estimateMyPropertyValue", "chat.writeABetterDescription"],
  "/pricing": ["chat.explainTheFees", "chat.areThereHiddenCosts", "chat.whatDoesTransparentPricingMean"],
  "/contact": ["chat.iWantToSpeakToSupport", "chat.iWantToListMyProperty"],
};

const PROPERTY_SUGGESTIONS = [
  "chat.isThisPropertyAvailable",
  "chat.areThereCommunityFees",
  "chat.howFarIsTheBeach",
  "chat.canIRequestAViewing",
];

function matchByPrefix<T>(table: Record<string, T>, route: string, fallback: T): T {
  if (route in table) return table[route];
  const match = Object.keys(table)
    .filter((prefix) => prefix !== "/" && route.startsWith(prefix))
    .sort((a, b) => b.length - a.length)[0];
  return match ? table[match] : fallback;
}

/** The greeting's message key and values. */
export function getGreetingForPage(route: string, listing?: Listing | null): { key: string; params?: Record<string, string> } {
  if (listing) return { key: "chat.greetingListing", params: { title: listing.title } };
  if (route.startsWith("/list-with-ai")) return { key: "chat.greetingList" };
  if (route.startsWith("/pricing")) return { key: "chat.greetingPricing" };
  if (route.startsWith("/ai-search") || route.startsWith("/explore")) return { key: "chat.greetingSearch" };
  if (route.startsWith("/contact")) return { key: "chat.greetingContact" };
  return { key: "chat.greetingDefault" };
}

export function getPageSuggestions(route: string): string[] {
  if (route.startsWith("/property/")) return PROPERTY_SUGGESTIONS;
  return matchByPrefix(PAGE_SUGGESTIONS, route, PAGE_SUGGESTIONS["/"]);
}

export function getQuickActions(route: string): QuickAction[] {
  if (route.startsWith("/property/")) return PROPERTY_QUICK_ACTIONS;
  return matchByPrefix(PAGE_QUICK_ACTIONS, route, GLOBAL_QUICK_ACTIONS);
}

/** Keyword routing to the page that best matches what the visitor is trying to do. */
export function detectNavigationIntent(message: string): NavigationIntent | null {
  const m = message.toLowerCase();
  if (/(sell|list my|upload photo|create my listing)/.test(m)) {
    return { href: "/list-with-ai", label: "Start listing with Zouza" };
  }
  if (/(rent|rental)/.test(m) && !/(buy|purchase)/.test(m)) {
    return { href: "/explore", label: "Explore Homes" };
  }
  if (/(buy|purchase|villa|investment|invest|show me homes|find.*home)/.test(m)) {
    return { href: "/ai-search", label: "Go to AI Search" };
  }
  if (/(pricing|fee|cost)/.test(m)) {
    return { href: "/pricing", label: "View pricing" };
  }
  if (/how (does|it) .*work/.test(m)) {
    return { href: "/how-it-works", label: "How it works" };
  }
  if (/(contact support|speak to support|talk to.*human|need help)/.test(m)) {
    return { href: "/contact", label: "Contact support" };
  }
  return null;
}

const ADVICE_PATTERN = /(legal advice|tax advice|financial advice|should i invest|is this a good investment|guarantee)/;

export interface SuziReply {
  text: string;
  navigation: NavigationIntent | null;
}

/** Answers within a property's own data — thin, named wrapper over the per-listing agent for spec parity. */
export function getPropertyAnswer(message: string, listing: Listing): string {
  return answerAgentQuestion(listing, message);
}

export function getSuziResponse(message: string, context: SuziContext): SuziReply {
  const trimmed = message.trim();
  if (!trimmed) {
    return { text: "Tell me what you're looking for and I'll take it from there.", navigation: null };
  }

  const lower = trimmed.toLowerCase();
  if (ADVICE_PATTERN.test(lower)) {
    return {
      text: "I can explain general property information, but I can't provide legal, tax, or financial advice. For that, please speak with a qualified professional.",
      navigation: null,
    };
  }

  if (context.listing) {
    return { text: getPropertyAnswer(trimmed, context.listing), navigation: null };
  }

  const navigation = detectNavigationIntent(trimmed);
  if (navigation) {
    return { text: "I can help with that — tap below and I'll take you there.", navigation };
  }

  return { text: chatRespond(trimmed), navigation: null };
}
