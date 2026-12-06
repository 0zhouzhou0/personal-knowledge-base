// Publish by committing one notes/*.typ file to main.
// A private GitHub App is created in the owner's browser (manifest flow).
// Its signing key stays in IndexedDB as a non-extractable CryptoKey.
// There is no client secret in the repo and no request that writes without that key.

import { appJwt, pemToCryptoKey, randomToken } from "./github-crypto.js";
import { isBlockedSlug, validateSlug } from "./note-file.js";

export const OWNER = "0zhouzhou0";
export const REPO = "personal-knowledge-base";
export const BRANCH = "main";

const API = "https://api.github.com";
const DB = "kb-notes-publisher";
const STORE = "auth";
const STATE_KEY = "kb-oauth-state";

function pageUrl() {
  const url = new URL(window.location.href);
  let path = url.pathname;
  if (path.endsWith("index.html")) path = path.slice(0, -"index.html".length);
  if (!path.endsWith("/")) path += "/";
  return `${url.origin}${path}`;
}

function siteUrl() {
  return new URL("../", pageUrl()).href;
}

function authHeaders(token, extra) {
  return {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  };
}

async function readError(res) {
  let message = `GitHub 返回 ${res.status}`;
  try {
    const data = await res.json();
    if (data && data.message) message = data.message;
  } catch {
    /* ignore */
  }
  return String(message)
    .replace(/gh[opurs]_[A-Za-z0-9_]+/g, "…")
    .slice(0, 400);
}

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadAuth() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).get("current");
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function saveAuth(record) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(record, "current");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAuth() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete("current");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function installUrl(slug) {
  if (!/^[a-z0-9-]+$/.test(slug || "")) throw new Error("应用地址异常");
  return `https://github.com/apps/${slug}/installations/new`;
}

export function startManifest() {
  const state = randomToken(16);
  sessionStorage.setItem(STATE_KEY, state);
  const home = pageUrl();
  const suffix = randomToken(2);
  const manifest = {
    name: `KB Notes ${suffix}`,
    url: siteUrl(),
    hook_attributes: { url: siteUrl(), active: false },
    redirect_url: home,
    setup_url: home,
    callback_urls: [home],
    setup_on_update: true,
    request_oauth_on_install: false,
    public: false,
    default_events: [],
    default_permissions: { contents: "write" },
    description: "Commits Typst notes to the personal knowledge base.",
  };
  const form = document.getElementById("gh-manifest");
  form.action = `https://github.com/settings/apps/new?state=${encodeURIComponent(state)}`;
  form.elements.manifest.value = JSON.stringify(manifest);
  form.submit();
}

async function deleteApp(appId, key) {
  const jwt = await appJwt(appId, key);
  await fetch(`${API}/app`, { method: "DELETE", headers: authHeaders(jwt) });
}

async function exchange(code) {
  const res = await fetch(`${API}/app-manifests/${encodeURIComponent(code)}/conversions`, {
    method: "POST",
    headers: authHeaders(null),
  });
  if (!res.ok) throw new Error(`授权没有完成：${await readError(res)}`);
  const data = await res.json();
  const pem = data.pem;
  const owner = data.owner && data.owner.login;
  const appId = data.id;
  const slug = data.slug;
  data.pem = undefined;
  data.client_secret = undefined;
  data.webhook_secret = undefined;
  if (!pem || !appId || !slug || !owner) throw new Error("授权结果不完整");
  const privateKey = await pemToCryptoKey(pem);
  if (owner !== OWNER) {
    try {
      await deleteApp(appId, privateKey);
    } catch {
      /* the stray app belongs to that account */
    }
    throw new Error("只有仓库所有者可以授权发布。如果刚创建了应用，到 GitHub → Settings → Developer settings → GitHub Apps 里删掉它。");
  }
  const record = { appId, slug, owner, installationId: null, privateKey };
  await saveAuth(record);
  return record;
}

async function lookupInstallation(auth) {
  const jwt = await appJwt(auth.appId, auth.privateKey);
  const res = await fetch(`${API}/repos/${OWNER}/${REPO}/installation`, { headers: authHeaders(jwt) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(await readError(res));
  const data = await res.json();
  if (data.account && data.account.login !== OWNER) return null;
  if (data.app_id && Number(data.app_id) !== Number(auth.appId)) return null;
  return data.id || null;
}

export async function handleRedirect() {
  const url = new URL(window.location.href);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cameBack = url.searchParams.has("installation_id") || url.searchParams.has("setup_action");
  if (code || cameBack) {
    url.searchParams.delete("code");
    url.searchParams.delete("state");
    url.searchParams.delete("installation_id");
    url.searchParams.delete("setup_action");
    history.replaceState({}, "", url);
  }
  if (code) {
    const expected = sessionStorage.getItem(STATE_KEY);
    sessionStorage.removeItem(STATE_KEY);
    if (!expected || expected !== state) {
      return { kind: "error", message: "授权状态对不上，请重新点一次授权。" };
    }
    try {
      const auth = await exchange(code);
      const installationId = await lookupInstallation(auth);
      if (!installationId) {
        window.location.assign(installUrl(auth.slug));
        return { kind: "redirecting", message: "正在打开 GitHub 的安装页面…" };
      }
      auth.installationId = installationId;
      await saveAuth(auth);
      return { kind: "ready", message: "已授权，可以发布。" };
    } catch (error) {
      return { kind: "error", message: error.message || "授权没有完成。" };
    }
  }
  const auth = await loadAuth().catch(() => null);
  if (!auth || !auth.privateKey) {
    return { kind: "none", message: "预览不用登录。发布前需要用你的 GitHub 授权一次。" };
  }
  if (!auth.installationId || cameBack) {
    try {
      const installationId = await lookupInstallation(auth);
      if (installationId) {
        auth.installationId = installationId;
        await saveAuth(auth);
        return { kind: "ready", message: "已授权，可以发布。" };
      }
    } catch (error) {
      return { kind: "error", message: error.message || "还不能确认安装。" };
    }
    return {
      kind: "needs-install",
      message: "应用已创建，还需要安装到 personal-knowledge-base 这个仓库。",
      installUrl: installUrl(auth.slug),
    };
  }
  return { kind: "ready", message: "已授权，可以发布。" };
}

function encodePath(path) {
  return path.split("/").map(encodeURIComponent).join("/");
}

function utf8Base64(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  const size = 0x8000;
  for (let i = 0; i < bytes.length; i += size) {
    bin += String.fromCharCode(...bytes.subarray(i, i + size));
  }
  return btoa(bin);
}

async function mintToken(auth) {
  const jwt = await appJwt(auth.appId, auth.privateKey);
  const res = await fetch(`${API}/app/installations/${auth.installationId}/access_tokens`, {
    method: "POST",
    headers: authHeaders(jwt, { "Content-Type": "application/json" }),
    body: JSON.stringify({
      repositories: [REPO],
      permissions: { contents: "write" },
    }),
  });
  if (!res.ok) throw new Error(await readError(res));
  const data = await res.json();
  if (!data.token) throw new Error("没有拿到写入凭证");
  return data.token;
}

async function github(path, token, options = {}) {
  return fetch(`${API}${path}`, {
    ...options,
    headers: authHeaders(token, options.headers),
  });
}

export async function publishNote({ auth, slug, content, message, create }) {
  if (BRANCH !== "main") throw new Error("只能发布到 main");
  const problem = validateSlug(slug, {});
  if (problem) throw new Error(problem);
  if (isBlockedSlug(slug)) throw new Error("这个地址不能发布");
  const rel = `notes/${slug}.typ`;
  if (!/^notes\/[a-z0-9/-]+\.typ$/.test(rel) || rel.includes("..")) {
    throw new Error("只能写入 notes 目录里的笔记");
  }
  let token = await mintToken(auth);
  const apiPath = `/repos/${OWNER}/${REPO}/contents/${encodePath(rel)}`;
  const put = async (sha) =>
    github(apiPath, token, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message,
        content: utf8Base64(content),
        branch: BRANCH,
        ...(sha ? { sha } : {}),
      }),
    });
  const readSha = async () => {
    const existing = await github(`${apiPath}?ref=${BRANCH}`, token);
    if (existing.status === 404) return null;
    if (!existing.ok) throw new Error(await readError(existing));
    const data = await existing.json();
    if (!data || data.type !== "file" || !data.sha) throw new Error("目标不是一篇笔记");
    return data.sha;
  };
  let sha = await readSha();
  if (sha && create) throw new Error("已经有一篇笔记用了这个地址");
  if (!sha && !create) throw new Error("找不到原来的笔记，没有覆盖它");
  let res = await put(sha);
  if (res.status === 409 || res.status === 422) {
    sha = await readSha();
    if (sha && create) throw new Error("已经有一篇笔记用了这个地址");
    res = await put(sha);
  }
  token = "";
  if (!res.ok) throw new Error(`发布失败：${await readError(res)}`);
  return res.json();
}
