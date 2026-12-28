import { normalizeAmenities, normalizeCharges, normalizeRentToOwn } from "@/lib/listing-details";
import { PROPERTY_TYPES, type ListingFacts, type PropertyType } from "@/lib/types";
import { z } from "zod";

/** The mobile app's listing draft (its own camelCase shape) and its translation to `ListingFacts`. */
export const draftSchema = z.object({
  intent: z.enum(["rent_out", "sell"]),
  positioning: z.enum(["rent_long", "rent_holiday", "sale"]).optional(),
  propertyType: z.string().max(40),
  city: z.string().max(100),
  addressArea: z.string().max(200).default(""),
  bedrooms: z.number().int().min(0).max(50),
  bathrooms: z.number().min(0).max(50),
  sizeM2: z.number().min(0).max(100_000),
  pool: z.boolean().default(false),
  seaView: z.boolean().default(false),
  garage: z.boolean().default(false),
  petsAllowed: z.boolean().default(false),
  furnished: z.boolean().default(false),
  terrace: z.boolean().optional(),
  garden: z.boolean().optional(),
  style: z.string().max(100).optional(),
  modernisationLevel: z.string().max(100).optional(),
  kitchenStyle: z.string().max(100).optional(),
  priceMonthly: z.number().min(0).optional(),
  priceSale: z.number().min(0).optional(),
  utilitiesMonthly: z.number().min(0).optional(),
  deposit: z.number().min(0).optional(),
  ownerRules: z.string().max(1000).optional(),
  notes: z.string().max(4000).optional(),
  /** The structured details (amenities and who may use them, rental conditions, rent-to-own). */
  details: z.record(z.string(), z.unknown()).optional(),
  /** The owner's language (e.g. "de"): the listing comes back in it. */
  language: z.string().regex(/^[a-z]{2,3}$/).optional(),
  photoCount: z.number().int().min(0).max(100).optional(),
});

function toPropertyType(value: string): PropertyType {
  if ((PROPERTY_TYPES as string[]).includes(value)) return value as PropertyType;
  // The app also offers "loft"; the closest web type is an apartment.
  return value === "loft" ? "apartment" : "apartment";
}

/**
 * The app's draft as the website's facts. Style, condition and kitchen hints come from an AI
 * looking at the photos, so they are accepted (older app builds send them) but never used: a guess
 * must not end up in a listing as a fact. A terrace or garden is passed on without saying whose.
 */
export function toFacts(draft: z.infer<typeof draftSchema>): ListingFacts {
  const notes = [
    draft.notes,
    draft.positioning === "rent_holiday" && "Positioned as a holiday let (short stays).",
  ]
    .filter(Boolean)
    .join(" ");

  const amenities = normalizeAmenities(draft.details?.amenities);
  for (const kind of ["terrace", "garden"] as const) {
    if (draft[kind] && !amenities.some((a) => a.kind === kind)) amenities.push({ kind, access: null });
  }
  const d = draft.details ?? {};
  const text = (v: unknown, max = 4000) => (typeof v === "string" ? v.slice(0, max) : undefined);
  const number = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

  return {
    details: {
      amenities,
      other_details: text(d.other_details),
      max_occupants: number(d.max_occupants),
      currency: text(d.currency, 3),
      advance_rent_months: number(d.advance_rent_months),
      advance_includes_first_month: d.advance_includes_first_month !== false,
      upfront_charges: normalizeCharges(d.upfront_charges),
      rental_conditions: text(d.rental_conditions),
      rent_to_own: normalizeRentToOwn(d.rent_to_own),
    },
    intent: draft.intent,
    title: "",
    address_area: draft.addressArea,
    city: draft.city,
    country: "Spain",
    property_type: toPropertyType(draft.propertyType),
    bedrooms: draft.bedrooms,
    bathrooms: draft.bathrooms,
    size_m2: draft.sizeM2,
    floor: null,
    pool: draft.pool,
    sea_view: draft.seaView,
    garage: draft.garage,
    pets_allowed: draft.petsAllowed,
    furnished: draft.furnished,
    price: draft.intent === "sell" ? (draft.priceSale ?? 0) : (draft.priceMonthly ?? 0),
    utilities_monthly: draft.utilitiesMonthly ?? null,
    deposit: draft.deposit ?? null,
    available_from: "",
    owner_rules: draft.ownerRules ?? "",
    notes,
    photo_count: draft.photoCount ?? 0,
    language: draft.language,
  };
}
