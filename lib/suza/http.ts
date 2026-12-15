export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

/** True when the declared body size is over `max`, checked before anything is read. */
export function tooLarge(request: Request, max: number): boolean {
  return Number(request.headers.get("content-length") ?? 0) > max;
}
