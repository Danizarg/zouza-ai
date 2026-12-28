import { encodeRfc3986, sha256Hex, signRequest } from "./r2-sign.ts";

/**
 * The few Cloudflare R2 calls Zouza needs, over its S3 address. No dependencies and
 * no server-only guard, so scripts/check-r2-client.mjs can run it against a local
 * stand-in. The website uses it through lib/r2.ts.
 */
export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  /** Only for tests: a stand-in for https://<account>.r2.cloudflarestorage.com */
  endpoint?: string;
}

const encodeKey = (key: string) => key.split("/").map(encodeRfc3986).join("/");

export function createR2Client(config: R2Config) {
  const origin = (config.endpoint || `https://${config.accountId}.r2.cloudflarestorage.com`).replace(/\/$/, "");
  const host = new URL(origin).host;

  async function call(
    method: "GET" | "PUT" | "DELETE" | "HEAD",
    key: string | null,
    options: { query?: Record<string, string>; body?: Uint8Array; headers?: Record<string, string>; timeoutMs?: number } = {},
  ): Promise<Response> {
    const path = `/${config.bucket}${key ? `/${encodeKey(key)}` : ""}`;
    const headers = signRequest({
      method,
      host,
      path,
      query: options.query,
      headers: options.headers,
      payloadHash: sha256Hex(options.body ?? ""),
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
      region: "auto",
      service: "s3",
      date: new Date(),
    });
    const query = options.query
      ? `?${Object.entries(options.query)
          .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
          .join("&")}`
      : "";
    return fetch(`${origin}${path}${query}`, {
      method,
      headers,
      body: options.body as BodyInit | undefined,
      signal: AbortSignal.timeout(options.timeoutMs ?? 20_000),
    });
  }

  /** Stores one object for a year of caching: its key is unique and never reused. */
  async function put(key: string, body: Uint8Array, contentType: string): Promise<void> {
    const res = await call("PUT", key, {
      body,
      headers: { "content-type": contentType, "cache-control": "public, max-age=31536000, immutable" },
    });
    if (!res.ok) throw new Error(`R2 put ${res.status}: ${(await res.text().catch(() => "")).slice(0, 200)}`);
  }

  return {
    /** Stores one photo for a year of caching: its key is unique and never reused. */
    putPhoto: put,

    /** Stores one of Zouza's spoken lines (a WAV), under a key made from the line and her voice. */
    putClip: (key: string, body: Uint8Array) => put(key, body, "audio/wav"),

    /** One stored object, or null when there is none. Waits a few seconds at most: it sits in front of a slower job. */
    async getObject(key: string, timeoutMs = 4_000): Promise<Uint8Array | null> {
      const res = await call("GET", key, { timeoutMs });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`R2 get ${res.status}`);
      return new Uint8Array(await res.arrayBuffer());
    },

    async deletePhoto(key: string): Promise<void> {
      const res = await call("DELETE", key);
      if (!res.ok && res.status !== 404) throw new Error(`R2 delete ${res.status}`);
    },

    /** Every key that starts with `prefix`. */
    async listPhotos(prefix: string): Promise<string[]> {
      const keys: string[] = [];
      let token = "";
      for (let page = 0; page < 50; page++) {
        const res = await call("GET", null, {
          query: { "list-type": "2", prefix, ...(token ? { "continuation-token": token } : {}) },
        });
        if (!res.ok) throw new Error(`R2 list ${res.status}`);
        const xml = await res.text();
        for (const m of xml.matchAll(/<Key>([^<]+)<\/Key>/g)) keys.push(m[1]);
        const next = /<NextContinuationToken>([^<]+)<\/NextContinuationToken>/.exec(xml)?.[1];
        if (!next) break;
        token = next;
      }
      return keys;
    },

    /**
     * Whether the keys can list the bucket, which is what deleting a person's photos needs.
     * On failure says why (an HTTP status and R2's error code such as AccessDenied or NoSuchBucket); never the keys.
     */
    async check(): Promise<{ ok: boolean; status?: number; code?: string; error?: string; cause?: string }> {
      try {
        const res = await call("GET", null, { query: { "list-type": "2", "max-keys": "1" } });
        if (res.ok) return { ok: true, status: res.status };
        const code = /<Code>([^<]+)<\/Code>/.exec(await res.text().catch(() => ""))?.[1];
        return { ok: false, status: res.status, code };
      } catch (e) {
        const cause = e instanceof Error ? (e.cause as { code?: string; message?: string } | undefined) : undefined;
        return {
          ok: false,
          error: e instanceof Error ? e.message : "request failed",
          cause: cause ? String(cause.code ?? cause.message ?? "").slice(0, 120) : undefined,
        };
      }
    },
  };
}
