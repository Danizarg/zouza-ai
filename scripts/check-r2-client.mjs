// Runs lib/r2-client.ts against a local stand-in for R2 that checks every signature.
// Run: node --experimental-strip-types scripts/check-r2-client.mjs
import http from "node:http";
import { createR2Client } from "../lib/r2-client.ts";
import { sha256Hex, signRequest } from "../lib/r2-sign.ts";

const KEY = { accessKeyId: "TESTKEYID", secretAccessKey: "testsecret/with+chars" };
const store = new Map();
const bad = [];

const server = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);
  const url = new URL(req.url, "http://x");
  // Re-sign what actually arrived and compare.
  const auth = req.headers.authorization ?? "";
  const signedNames = /SignedHeaders=([^,]+)/.exec(auth)?.[1].split(";") ?? [];
  const headers = {};
  for (const n of signedNames) if (n !== "host" && !n.startsWith("x-amz-")) headers[n] = req.headers[n];
  const date = new Date(req.headers["x-amz-date"].replace(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/, "$1-$2-$3T$4:$5:$6Z"));
  const expected = signRequest({
    method: req.method, host: req.headers.host, path: url.pathname.replace(/%2F/gi, "/"), headers,
    query: Object.fromEntries([...url.searchParams].map(([k, v]) => [k, v])),
    payloadHash: sha256Hex(body), ...KEY, region: "auto", service: "s3", date,
  }).authorization;
  if (req.headers["x-amz-content-sha256"] !== sha256Hex(body) || expected !== auth) {
    bad.push(`${req.method} ${req.url}`);
    res.writeHead(403).end();
    return;
  }
  const key = decodeURIComponent(url.pathname).replace(/^\/bkt\/?/, "");
  if (req.method === "PUT") { store.set(key, { body, type: req.headers["content-type"], cache: req.headers["cache-control"] }); res.writeHead(200).end(); }
  else if (req.method === "HEAD") res.writeHead(url.pathname === "/bkt" ? 200 : 404).end();
  else if (req.method === "DELETE") { store.delete(key); res.writeHead(204).end(); }
  else if (req.method === "GET" && key) {
    const held = store.get(key);
    if (held) res.writeHead(200, { "content-type": held.type }).end(held.body);
    else res.writeHead(404).end("<Error><Code>NoSuchKey</Code></Error>");
  } else if (req.method === "GET") {
    const prefix = url.searchParams.get("prefix") ?? "";
    const all = [...store.keys()].filter((k) => k.startsWith(prefix)).sort();
    const start = Number(url.searchParams.get("continuation-token") ?? 0);
    const page = all.slice(start, start + 2); // two per page, to exercise paging
    const more = start + 2 < all.length;
    res.writeHead(200, { "content-type": "application/xml" }).end(
      `<ListBucketResult>${page.map((k) => `<Contents><Key>${k}</Key></Contents>`).join("")}` +
      `${more ? `<NextContinuationToken>${start + 2}</NextContinuationToken>` : ""}</ListBucketResult>`);
  } else res.writeHead(405).end();
});
await new Promise((r) => server.listen(0, r));
const endpoint = `http://127.0.0.1:${server.address().port}`;
const r2 = createR2Client({ accountId: "acct", bucket: "bkt", endpoint, ...KEY });

let failed = 0;
const check = (name, ok) => { console.log(`${ok ? "ok  " : "FAIL"} ${name}`); if (!ok) failed++; };

check("bucket check passes with right keys", (await r2.check()).ok);
const wrong = await createR2Client({ accountId: "acct", bucket: "bkt", endpoint, ...KEY, secretAccessKey: "wrong" }).check();
check("bucket check fails with a wrong secret and says 403", !wrong.ok && wrong.status === 403);
const keys = ["u1/l1/00-aa.jpg", "u1/l1/01-bb.webp", "u1/l2/00-cc.jpg", "u1/l2/01-dd.jpg", "u1/l2/02-ee.png", "u2/l9/00-ff.jpg"];
for (const k of keys) await r2.putPhoto(k, new Uint8Array([1, 2, 3, keys.indexOf(k)]), "image/jpeg");
check("put stores body, type and year-long cache header", store.get(keys[0]).body.length === 4 && store.get(keys[0]).type === "image/jpeg" && /max-age=31536000/.test(store.get(keys[0]).cache));
check("list pages through all of one user's keys", JSON.stringify(await r2.listPhotos("u1/")) === JSON.stringify(keys.slice(0, 5)));
await r2.deletePhoto("u1/l1/00-aa.jpg");
check("delete removes one key", !store.has("u1/l1/00-aa.jpg") && store.size === 5);
for (const k of await r2.listPhotos("u1/")) await r2.deletePhoto(k);
check("deleting a whole user leaves other users alone", store.size === 1 && store.has("u2/l9/00-ff.jpg"));
check("a key with spaces and symbols signs and stores", await r2.putPhoto("u3/l 1/a+b(1).jpg", new Uint8Array([9]), "image/jpeg").then(() => store.has("u3/l 1/a+b(1).jpg")));
const line = new Uint8Array([82, 73, 70, 70, 7, 8, 9]);
check("a line nobody has stored reads back as null", (await r2.getObject("voice/v1/none.wav")) === null);
await r2.putClip("voice/v1/abc.wav", line);
check("a stored line is saved as audio/wav with a year-long cache header", store.get("voice/v1/abc.wav").type === "audio/wav" && /max-age=31536000/.test(store.get("voice/v1/abc.wav").cache));
check("a stored line reads back byte for byte", JSON.stringify([...(await r2.getObject("voice/v1/abc.wav"))]) === JSON.stringify([...line]));
const brokenGet = await createR2Client({ accountId: "acct", bucket: "bkt", endpoint, ...KEY, secretAccessKey: "wrong" }).getObject("voice/v1/abc.wav").then(() => "read", (e) => String(e.message));
check("a read with a wrong secret fails with the status, not as null", /R2 get 403/.test(brokenGet));
check("every request but the two deliberate wrong-secret ones carried a valid signature", bad.length === 2 && bad[0].startsWith("GET /bkt?") && bad[1].startsWith("GET /bkt/voice"));
if (bad.length !== 2) console.log("  rejected:", bad);
server.close();
process.exit(failed ? 1 : 0);
