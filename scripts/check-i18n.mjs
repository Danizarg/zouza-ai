// Checks the website's translations. Run: node --experimental-strip-types scripts/check-i18n.mjs
//
// Fails when
//   - a key used in app/ or components/ (t("…"), <T k="…">, or a key kept in data) is missing in English,
//   - a language's text has other {placeholders} than the English one,
//   - a language has a key English lacks.
// Keys built from template literals are listed by prefix; each prefix must match at least one key.
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { MESSAGES } from "../lib/i18n/messages/index.ts";

const folder = new URL("../lib/i18n/messages/locales/", import.meta.url);
for (const f of readdirSync(folder)) MESSAGES[f.replace(".json", "")] = JSON.parse(readFileSync(new URL(f, folder), "utf8"));

const root = fileURLToPath(new URL("..", import.meta.url));
const en = MESSAGES.en;
const has = (key) => Object.hasOwn(en, key);
const namespaces = new Set(Object.keys(en).map((k) => k.split(".")[0]));

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    return e.isDirectory() ? files(path) : /\.tsx?$/.test(e.name) ? [path] : [];
  });
}

const used = new Map(); // key -> first place
const prefixes = new Map(); // template prefix -> first place

for (const file of ["app", "components", "lib/ai/suzi-assistant.ts"].flatMap((p) =>
  p.endsWith(".ts") ? [join(root, p)] : files(join(root, p)),
)) {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
  const at = (node) => `${relative(root, file)}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
  const add = (map, key, node) => map.has(key) || map.set(key, at(node));

  /** The key(s) an argument of t() can be: through ?: and ??, not through conditions. */
  function keysOf(node) {
    if (!node) return;
    if (ts.isStringLiteralLike(node)) add(used, node.text, node);
    else if (ts.isTemplateExpression(node)) add(prefixes, node.head.text, node);
    else if (ts.isConditionalExpression(node)) [node.whenTrue, node.whenFalse].forEach(keysOf);
    else if (ts.isBinaryExpression(node)) [node.left, node.right].forEach(keysOf);
    else if (ts.isParenthesizedExpression(node) || ts.isJsxExpression(node)) keysOf(node.expression);
  }

  (function visit(node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      if (node.expression.text === "t") keysOf(node.arguments[0]);
      if (node.expression.text === "translate") keysOf(node.arguments[1]);
    } else if (ts.isJsxAttribute(node) && node.name.getText() === "k") {
      keysOf(node.initializer);
    } else if (ts.isStringLiteral(node) && /^[a-z][A-Za-z]*(\.\w+)+$/.test(node.text)) {
      // A key kept in data (label: "nav.pricing") and translated where it is shown.
      if (namespaces.has(node.text.split(".")[0])) add(used, node.text, node);
    }
    ts.forEachChild(node, visit);
  })(source);
}

const placeholders = (text) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort().join(" ");
const problems = [];

for (const [key, where] of used) if (!has(key)) problems.push(`missing in English: "${key}" (${where})`);
for (const [prefix, where] of prefixes) {
  if (!Object.keys(en).some((k) => k.startsWith(prefix))) problems.push(`no key starts with "${prefix}" (${where})`);
}
for (const [language, messages] of Object.entries(MESSAGES)) {
  for (const [key, text] of Object.entries(messages)) {
    if (!has(key)) problems.push(`${language}: "${key}" is not in English`);
    else if (placeholders(text) !== placeholders(en[key])) {
      problems.push(`${language}: "${key}" has {${placeholders(text)}}, English has {${placeholders(en[key])}}`);
    }
  }
}

const total = Object.keys(en).length;
console.log(`${used.size} literal keys used, ${total} English texts`);
console.log(`Built from a template: ${[...prefixes.keys()].map((p) => `${p}*`).join(", ")}`);
for (const [language, messages] of Object.entries(MESSAGES)) {
  const count = Object.keys(messages).filter(has).length;
  console.log(`  ${language}: ${count}/${total} (${Math.round((count / total) * 100)}%)`);
}
if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n${problems.join("\n")}`);
  process.exit(1);
}
console.log("Translations are consistent.");
