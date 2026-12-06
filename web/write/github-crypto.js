// Turn a GitHub App PEM into a non-extractable signing key and a short-lived JWT.
// The private key never leaves the browser.

function derLen(length) {
  if (length < 0x80) return Uint8Array.of(length);
  const bytes = [];
  let n = length;
  while (n > 0) {
    bytes.push(n & 0xff);
    n = Math.floor(n / 256);
  }
  bytes.reverse();
  return Uint8Array.of(0x80 | bytes.length, ...bytes);
}

function derWrap(tag, content) {
  const len = derLen(content.length);
  const out = new Uint8Array(1 + len.length + content.length);
  out[0] = tag;
  out.set(len, 1);
  out.set(content, 1 + len.length);
  return out;
}

const RSA_ALG = Uint8Array.of(
  0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00,
);

export function decodePem(pem) {
  const body = String(pem).replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const bin = atob(body);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

export function pkcs1ToPkcs8(pkcs1) {
  const version = Uint8Array.of(0x02, 0x01, 0x00);
  const octet = derWrap(0x04, pkcs1);
  const body = new Uint8Array(version.length + RSA_ALG.length + octet.length);
  body.set(version, 0);
  body.set(RSA_ALG, version.length);
  body.set(octet, version.length + RSA_ALG.length);
  return derWrap(0x30, body);
}

export async function pemToCryptoKey(pem) {
  const pkcs8 = /BEGIN PRIVATE KEY/.test(pem) ? decodePem(pem) : pkcs1ToPkcs8(decodePem(pem));
  return crypto.subtle.importKey(
    "pkcs8",
    pkcs8,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
}

function b64url(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export async function appJwt(appId, key, now = Math.floor(Date.now() / 1000)) {
  const header = b64url(new TextEncoder().encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const payload = b64url(
    new TextEncoder().encode(
      JSON.stringify({ iat: now - 60, exp: now + 8 * 60, iss: String(appId) }),
    ),
  );
  const data = new TextEncoder().encode(`${header}.${payload}`);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "RSASSA-PKCS1-v1_5" }, key, data));
  return `${header}.${payload}.${b64url(sig)}`;
}

export function randomToken(bytes = 16) {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return [...buf].map((b) => b.toString(16).padStart(2, "0")).join("");
}
