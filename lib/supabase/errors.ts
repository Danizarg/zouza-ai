/** A sentence a person can act on for a write the database refused. */
export function describeWriteError(error: { code?: string; message?: string } | null): string {
  if (error?.code === "23514" && error.message?.includes("content_rejected")) {
    return "Some of the wording was rejected by our content filter. Change it and try again.";
  }
  if (error?.code === "23514" && error.message?.includes("listing_limit")) {
    return "You've reached the number of live listings on your plan. Unpublish one, or see Plan and billing.";
  }
  if (error?.code === "42501") {
    return "That isn't allowed. The listing may be unpublished, or one of you has blocked the other.";
  }
  return "Something went wrong. Please try again.";
}
