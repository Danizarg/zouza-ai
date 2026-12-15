// Checks lib/r2-sign.ts against the examples in AWS's Signature Version 4 documentation.
// Run: node --experimental-strip-types scripts/check-r2-sign.mjs
import { sha256Hex, signRequest } from "../lib/r2-sign.ts";

const base = {
  accessKeyId: "AKIAIOSFODNN7EXAMPLE",
  secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
  region: "us-east-1",
  service: "s3",
  host: "examplebucket.s3.amazonaws.com",
  date: new Date("2013-05-24T00:00:00Z"),
};
const empty = sha256Hex("");
const cases = [
  ["GET object with Range", { ...base, method: "GET", path: "/test.txt", headers: { range: "bytes=0-9" }, payloadHash: empty },
    "f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41"],
  ["PUT object", { ...base, method: "PUT", path: "/test%24file.text", payloadHash: sha256Hex("Welcome to Amazon S3."),
    headers: { date: "Fri, 24 May 2013 00:00:00 GMT", "x-amz-storage-class": "REDUCED_REDUNDANCY" } },
    "98ad721746da40c64f1a55b78f14c238d841ea1380cd77a1b5971af0ece108bd"],
  ["GET lifecycle", { ...base, method: "GET", path: "/", query: { lifecycle: "" }, payloadHash: empty },
    "fea454ca298b7da1c68078a5d1bdbfbbe0d65c699e0f91ac7a200a0136783543"],
  ["GET bucket list", { ...base, method: "GET", path: "/", query: { "max-keys": "2", prefix: "J" }, payloadHash: empty },
    "34b48302e7b5fa45bde8084f4b7868a86f0a534bc59db6670ed5711ef69dc6f7"],
];
let failed = 0;
for (const [name, input, expected] of cases) {
  const got = signRequest(input).authorization.split("Signature=")[1];
  const ok = got === expected;
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `\n  expected ${expected}\n  got      ${got}`}`);
}
process.exit(failed ? 1 : 0);
