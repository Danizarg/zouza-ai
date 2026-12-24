/** Recorded on the profile at sign-up (`profiles.terms_version`). Bump when the Terms change. */
export const TERMS_VERSION = "2026-12-24";

export const SUPPORT_EMAIL = "info@zouza.ai";

/**
 * Who legally runs Zouza. Both the Terms and the Privacy Policy print this once it is filled in;
 * it is deliberately empty until the owner supplies the real name and postal address.
 */
export const OPERATOR: { name: string; address: string } | null = null;
