export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

/** The Intl tag for an interface language. English keeps the European formats the site started with. */
const intlTag = (locale: string, english: string) => (locale === "en" ? english : locale);

const eur = new Map<string, Intl.NumberFormat>();

export function formatPrice(amount: number, locale = "en", digits = 0): string {
  const key = `${locale}:${digits}`;
  let format = eur.get(key);
  if (!format) {
    format = new Intl.NumberFormat(intlTag(locale, "en-IE"), {
      style: "currency",
      currency: "EUR",
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    eur.set(key, format);
  }
  return format.format(amount);
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function daysAgo(iso: string): number {
  const then = new Date(iso).getTime();
  return Math.max(0, Math.round((Date.now() - then) / 86_400_000));
}

export function formatDate(iso: string, locale = "en"): string {
  // Always the Gregorian calendar (Persian would otherwise switch calendars).
  return new Date(iso).toLocaleDateString(`${intlTag(locale, "en-GB")}-u-ca-gregory`, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/**
 * Total due at move-in: first month + utilities estimate + deposit.
 *
 * Zouza adds nothing to this. Every euro here goes to the owner or comes
 * back to the tenant — the platform is funded by the owner's subscription,
 * not by a cut of anyone's rent.
 */
export function totalMoveIn(input: {
  price_monthly?: number | null;
  utilities_monthly?: number | null;
  deposit?: number | null;
}): number {
  const rent = input.price_monthly ?? 0;
  const utilities = input.utilities_monthly ?? 0;
  const deposit = input.deposit ?? 0;
  return Math.round(rent + utilities + deposit);
}
