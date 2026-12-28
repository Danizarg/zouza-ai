export const CHECK_KINDS = ["identity", "ownership", "authorization"] as const;
export type CheckKind = (typeof CHECK_KINDS)[number];
export type CheckStatus = "draft" | "submitted" | "in_review" | "needs_info" | "passed" | "failed" | "expired";
export const DOCUMENT_FOR: Record<CheckKind, "id_document" | "land_registry" | "authorization_form"> = {
  identity: "id_document",
  ownership: "land_registry",
  authorization: "authorization_form",
};
export const LOCKED: CheckStatus[] = ["submitted", "in_review", "passed"];
export const DOCUMENT_BUCKET = "verification-docs";

export interface CheckRow {
  id: string;
  listing_id: string;
  kind: CheckKind;
  status: CheckStatus;
  message: string | null;
  submitted_at: string | null;
  decided_at: string | null;
}
export interface DocumentRow {
  id: string;
  kind: "id_document" | "land_registry" | "authorization_form";
  path: string;
  file_name: string;
  uploaded_at: string;
}
export interface AuthorizationRow {
  owner_details: Record<string, string>;
  agency_details: Record<string, string>;
  authority: Record<string, string>;
  property_details: Record<string, string>;
}
export const EMPTY_AUTHORIZATION: AuthorizationRow = { owner_details: {}, agency_details: {}, authority: {}, property_details: {} };

/** The engagement form ("Auftragsformular"), section by section. * = needed before it can be submitted. */
export const FORM: { section: keyof AuthorizationRow; fields: { key: string; required?: boolean; type?: string }[] }[] = [
  { section: "owner_details", fields: [{ key: "name", required: true }, { key: "email", type: "email" }, { key: "phone", type: "tel" }, { key: "address" }] },
  { section: "agency_details", fields: [{ key: "name", required: true }, { key: "tax_id" }, { key: "representative" }, { key: "email", type: "email" }, { key: "phone", type: "tel" }, { key: "address" }] },
  { section: "authority", fields: [{ key: "scope", required: true }, { key: "exclusive" }, { key: "from", type: "date" }, { key: "until", type: "date" }] },
  { section: "property_details", fields: [{ key: "address", required: true }, { key: "registry_number" }, { key: "cadastral_reference" }] },
];
