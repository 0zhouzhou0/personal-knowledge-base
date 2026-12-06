import assert from "node:assert/strict";
import { generateKeyPairSync, createPublicKey, verify } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { appJwt, pemToCryptoKey } from "../web/write/github-crypto.js";
import {
  NEW_IMPORTS,
  buildNote,
  isBlockedSlug,
  parseNote,
  slugifyTitle,
  uniqueSlug,
  validateSlug,
} from "../web/write/note-file.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const notesDir = join(root, "notes");

function trimmed(text) {
  return String(text || "").replace(/^\n+/u, "").replace(/\s+$/u, "");
}

for (const name of readdirSync(notesDir)) {
  if (!name.endsWith(".typ") || name.startsWith("_")) continue;
  const original = readFileSync(join(notesDir, name), "utf8");
  const parsed = parseNote(original);
  assert.ok(parsed, `${name} should parse`);
  assert.equal(typeof parsed.fields.title, "string");
  assert.ok(parsed.fields.title.length > 0, name);
  const rebuilt = buildNote({
    preamble: parsed.preamble,
    title: parsed.fields.title,
    date: parsed.fields.date || "",
    summary: parsed.fields.summary || "",
    example: Boolean(parsed.fields.example),
    tags: parsed.fields.tags || [],
    body: parsed.body,
  });
  const again = parseNote(rebuilt);
  assert.equal(again.fields.title, parsed.fields.title, name);
  assert.equal(again.fields.date || "", parsed.fields.date || "", name);
  assert.equal(again.fields.summary || "", parsed.fields.summary || "", name);
  assert.equal(Boolean(again.fields.example), Boolean(parsed.fields.example), name);
  assert.deepEqual(again.fields.tags, parsed.fields.tags, name);
  assert.equal(trimmed(again.preamble), trimmed(parsed.preamble), name);
  assert.equal(trimmed(again.body), trimmed(parsed.body), name);
  assert.match(rebuilt, /#show: note\.with\(/);
}

const fresh = buildNote({
  preamble: NEW_IMPORTS,
  title: '他说"你好"',
  date: "2026-12-06",
  summary: "一行摘要",
  example: false,
  tags: ["控制", "滤波"],
  body: "正文 $x$\n",
});
assert.match(fresh, /#import "\/template\/note\.typ": note, diagram/);
assert.match(fresh, /#import "\/template\/figures\.typ": first-order-block, rc-lowpass/);
assert.equal(parseNote(fresh).fields.title, '他说"你好"');
assert.deepEqual(parseNote(fresh).fields.tags, ["控制", "滤波"]);
assert.equal(parseNote(fresh).fields.example, false);

assert.equal(slugifyTitle("Yaw Strategy Optimization"), "yaw-strategy-optimization");
assert.equal(slugifyTitle("PID 控制"), "pid");
assert.equal(slugifyTitle(""), "");
const cjk = slugifyTitle("动态响应");
assert.match(cjk, /^note-[0-9a-f]{8}$/);
assert.equal(slugifyTitle("动态响应"), cjk);
assert.equal(uniqueSlug("poems", ["poems", "poems-2"]), "poems-3");
assert.equal(validateSlug("journal-2024"), "这个地址不能使用");
assert.equal(validateSlug("notes/journal-2024"), "这个地址不能使用");
assert.equal(isBlockedSlug("folder/journal-2024"), true);
assert.equal(validateSlug("../secret"), "地址只能用小写英文、数字和连字符");
assert.equal(validateSlug("poems", { existing: ["poems"] }), "已经有一篇笔记用了这个地址");
assert.equal(validateSlug("poems", { existing: ["poems"], current: "poems" }), "");
assert.equal(validateSlug("Hello"), "地址只能用小写英文、数字和连字符");

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const pem = privateKey.export({ type: "pkcs1", format: "pem" });
const key = await pemToCryptoKey(pem);
const now = 1_700_000_000;
const jwt = await appJwt(12345, key, now);
const [h, p, s] = jwt.split(".");
const header = JSON.parse(Buffer.from(h, "base64url").toString());
const payload = JSON.parse(Buffer.from(p, "base64url").toString());
assert.equal(header.alg, "RS256");
assert.equal(payload.iss, "12345");
assert.equal(payload.iat, now - 60);
assert.equal(payload.exp, now + 480);
assert.equal(
  verify(
    "RSA-SHA256",
    Buffer.from(`${h}.${p}`),
    createPublicKey(privateKey),
    Buffer.from(s, "base64url"),
  ),
  true,
);

if (process.argv.includes("--emit")) process.stdout.write(fresh);
else console.log("editor note tests ok");
