import {
  NEW_IMPORTS,
  buildNote,
  parseNote,
  slugifyTitle,
  splitTags,
  todayISO,
  uniqueSlug,
  validDate,
  validateSlug,
} from "./note-file.js";
import { clearAuth, handleRedirect, loadAuth, publishNote, startManifest } from "./github.js";
import { compileNote, onPreviewStatus, startPreview } from "./preview.js";

const RAW = "https://raw.githubusercontent.com/0zhouzhou0/personal-knowledge-base/main";
const DRAFT = "kb-draft";
const DEFAULT_BODY = `工作点附近，慢过程常常可以收成一阶滞后。

$ G(s) = K / (tau s + 1) $

$K$ 是稳态增益，$tau$ 是时间常数。`;

const form = document.getElementById("note-form");
const which = document.getElementById("which");
const titleInput = document.getElementById("title");
const dateInput = document.getElementById("date");
const slugInput = document.getElementById("slug");
const tagsInput = document.getElementById("tags");
const summaryInput = document.getElementById("summary");
const bodyInput = document.getElementById("body");
const slugHint = document.getElementById("slug-hint");
const authLine = document.getElementById("auth-line");
const authButton = document.getElementById("auth-button");
const signOut = document.getElementById("sign-out");
const publishButton = document.getElementById("publish");
const preview = document.getElementById("preview");
const previewStatus = document.getElementById("preview-status");
const pages = document.getElementById("preview-pages");
const errors = document.getElementById("preview-errors");
const result = document.getElementById("result");

let notes = [];
let slugs = [];
let editing = null;
let example = false;
let preamble = NEW_IMPORTS;
let slugTouched = false;
let settingSlug = false;
let dirty = false;
let authState = { kind: "none", message: "" };
let timer = 0;
let renderToken = 0;
let blobUrl = "";

onPreviewStatus((text) => {
  previewStatus.textContent = text;
});

function showAuth(state) {
  authState = state;
  authLine.textContent = state.message || "";
  const signedIn = state.kind === "ready" || state.kind === "needs-install";
  authButton.hidden = state.kind === "ready" || state.kind === "redirecting";
  authButton.textContent = state.kind === "needs-install" ? "安装到这个仓库" : "用 GitHub 授权";
  signOut.hidden = !signedIn;
}

function readDraft() {
  try {
    const raw = sessionStorage.getItem(DRAFT);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveDraft(pendingAuth) {
  sessionStorage.setItem(
    DRAFT,
    JSON.stringify({
      pendingAuth: Boolean(pendingAuth),
      editing,
      example,
      preamble,
      slugTouched,
      title: titleInput.value,
      date: dateInput.value,
      slug: slugInput.value,
      tags: tagsInput.value,
      summary: summaryInput.value,
      body: bodyInput.value,
    }),
  );
}

function setSlug(value) {
  settingSlug = true;
  slugInput.value = value;
  settingSlug = false;
  updateSlugHint();
}

function updateSlugHint() {
  const slug = slugInput.value.trim();
  slugHint.classList.remove("bad");
  if (editing) {
    slugHint.textContent = `文件是 notes/${slug}.typ，已有笔记不改地址。`;
    return;
  }
  if (!slug) {
    slugHint.textContent = "先写标题，地址会自动出来，也可以自己改。";
    return;
  }
  const problem = validateSlug(slug, { existing: slugs, current: null });
  if (problem) {
    slugHint.textContent = problem;
    slugHint.classList.add("bad");
    return;
  }
  slugHint.textContent = slug.startsWith("note-")
    ? `将发布为 notes/${slug}.typ。这是根据标题生成的稳定地址，可以改成更好记的英文。`
    : `将发布为 notes/${slug}.typ`;
}

function fillSelect() {
  which.replaceChildren();
  const fresh = document.createElement("option");
  fresh.value = "";
  fresh.textContent = "新笔记";
  which.append(fresh);
  for (const note of notes) {
    const option = document.createElement("option");
    option.value = note.slug;
    option.textContent = note.title;
    which.append(option);
  }
  which.value = editing && slugs.includes(editing) ? editing : "";
}

function blankNew() {
  editing = null;
  example = false;
  preamble = NEW_IMPORTS;
  titleInput.value = "";
  dateInput.value = todayISO();
  tagsInput.value = "";
  summaryInput.value = "";
  bodyInput.value = DEFAULT_BODY;
  slugTouched = false;
  slugInput.readOnly = false;
  setSlug("");
  which.value = "";
  dirty = false;
}

function applyParsed(slug, text) {
  const parsed = parseNote(text);
  if (!parsed || !parsed.fields.title) throw new Error("这篇笔记的文件头认不出来，没有改它。");
  editing = slug;
  example = Boolean(parsed.fields.example);
  preamble = parsed.preamble;
  titleInput.value = String(parsed.fields.title || "");
  dateInput.value = parsed.fields.date || todayISO();
  summaryInput.value = String(parsed.fields.summary || "");
  tagsInput.value = (parsed.fields.tags || []).join("，");
  bodyInput.value = String(parsed.body || "")
    .replace(/^\n+/u, "")
    .replace(/\s+$/u, "");
  slugTouched = true;
  slugInput.readOnly = true;
  setSlug(slug);
  which.value = slugs.includes(slug) ? slug : "";
  dirty = false;
}

function applyDraft(draft) {
  editing = draft.editing || null;
  example = Boolean(draft.example);
  preamble = draft.preamble || NEW_IMPORTS;
  slugTouched = Boolean(draft.slugTouched);
  titleInput.value = draft.title || "";
  dateInput.value = draft.date || todayISO();
  tagsInput.value = draft.tags || "";
  summaryInput.value = draft.summary || "";
  bodyInput.value = draft.body || "";
  slugInput.readOnly = Boolean(editing);
  setSlug(draft.slug || "");
  which.value = editing && slugs.includes(editing) ? editing : "";
  dirty = true;
}

async function openSlug(slug) {
  const text = await fetchNote(slug);
  applyParsed(slug, text);
  const url = new URL(window.location.href);
  url.search = "";
  url.searchParams.set("slug", slug);
  history.replaceState({}, "", url);
}

async function fetchNote(slug) {
  const path = slug.split("/").map(encodeURIComponent).join("/");
  const res = await fetch(`${RAW}/notes/${path}.typ`);
  if (!res.ok) throw new Error("读不到这篇笔记的源文件");
  return res.text();
}

function sourcePreamble() {
  let text = preamble || NEW_IMPORTS;
  if (/\b(?:rc-lowpass|first-order-block)\b/.test(bodyInput.value) && !text.includes("figures.typ")) {
    text = `${text.replace(/\s+$/u, "")}\n#import "/template/figures.typ": first-order-block, rc-lowpass\n`;
  }
  return text;
}

function currentSource() {
  return buildNote({
    preamble: sourcePreamble(),
    title: titleInput.value.trim() || "未命名",
    date: dateInput.value || todayISO(),
    summary: summaryInput.value.trim(),
    example,
    tags: splitTags(tagsInput.value),
    body: bodyInput.value,
  });
}

function showErrors(lines) {
  if (!lines.length) {
    errors.hidden = true;
    errors.textContent = "";
    return;
  }
  errors.hidden = false;
  errors.textContent = lines.join("\n");
}

async function renderPdf(bytes) {
  const pdfjs = await import("https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs");
  const lib = pdfjs.getDocument ? pdfjs : pdfjs.default;
  if (!lib || !lib.getDocument) throw new Error("PDF 预览组件没有加载");
  if (lib.GlobalWorkerOptions) {
    lib.GlobalWorkerOptions.workerSrc =
      "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs";
  }
  const doc = await lib.getDocument({ data: bytes.slice() }).promise;
  pages.replaceChildren();
  const width = Math.max(pages.clientWidth || preview.clientWidth || 640, 280);
  for (let i = 1; i <= doc.numPages; i += 1) {
    const page = await doc.getPage(i);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(2, (width / base.width) * Math.min(window.devicePixelRatio || 1, 2));
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.className = "page";
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    canvas.setAttribute("aria-label", `预览第 ${i} 页`);
    await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
    pages.append(canvas);
  }
  await doc.destroy();
}

function renderFrame(bytes) {
  if (blobUrl) URL.revokeObjectURL(blobUrl);
  blobUrl = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  pages.replaceChildren();
  const frame = document.createElement("iframe");
  frame.className = "pdf-frame";
  frame.title = "PDF 预览";
  frame.src = blobUrl;
  pages.append(frame);
}

async function runPreview() {
  const token = ++renderToken;
  preview.dataset.preview = "loading";
  previewStatus.textContent = "正在编译…";
  try {
    const { pdf, diagnostics } = await compileNote(currentSource());
    if (token !== renderToken) return;
    const failures = diagnostics.filter((line) => line.startsWith("error") || line.includes(": error"));
    showErrors(diagnostics);
    if (!pdf || !pdf.length) {
      preview.dataset.preview = "error";
      previewStatus.textContent = "这篇还排不出来";
      pages.replaceChildren();
      return;
    }
    try {
      await renderPdf(pdf);
    } catch {
      if (token !== renderToken) return;
      renderFrame(pdf);
    }
    if (token !== renderToken) return;
    preview.dataset.preview = failures.length ? "warn" : "ready";
    previewStatus.textContent = failures.length ? "预览里有错误" : "预览已更新";
  } catch (error) {
    if (token !== renderToken) return;
    preview.dataset.preview = "error";
    previewStatus.textContent = "预览没有完成";
    showErrors([error.message || String(error)]);
  }
}

function schedule(delay = 450) {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    void runPreview();
  }, delay);
}

function refreshSlugFromTitle() {
  if (editing || slugTouched) return;
  const base = slugifyTitle(titleInput.value);
  setSlug(base ? uniqueSlug(base, slugs) : "");
}

function clearResult() {
  result.hidden = true;
  result.classList.remove("bad");
  result.replaceChildren();
}

function showResult(ok, nodes) {
  result.hidden = false;
  result.classList.toggle("bad", !ok);
  result.replaceChildren(...nodes);
}

function paragraph(text) {
  const node = document.createElement("p");
  node.textContent = text;
  return node;
}

function link(href, text) {
  const node = document.createElement("a");
  node.href = href;
  node.textContent = text;
  node.rel = "noreferrer";
  return node;
}

function safeGithubUrl(value, prefix) {
  try {
    const url = new URL(value);
    if (url.origin !== "https://github.com") return "";
    if (!url.pathname.startsWith(prefix)) return "";
    return url.href;
  } catch {
    return "";
  }
}

function problems() {
  const title = titleInput.value.trim();
  const slug = slugInput.value.trim();
  const tags = splitTags(tagsInput.value);
  if (!title) return "写一个标题";
  if (title.length > 120) return "标题太长了";
  if (!validDate(dateInput.value)) return "日期用 YYYY-MM-DD";
  if (summaryInput.value.trim().length > 200) return "摘要留在一行里，短一点";
  if (tags.some((tag) => /[()\n]/.test(tag))) return "标签里不要加括号";
  if (bodyInput.value.length > 100000) return "正文太长了";
  return validateSlug(slug, { existing: slugs, current: editing });
}

async function authorize() {
  saveDraft(true);
  if (authState.kind === "needs-install" && authState.installUrl) {
    window.location.assign(authState.installUrl);
    return;
  }
  startManifest();
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  void publish();
});

authButton.addEventListener("click", () => {
  void authorize();
});

signOut.addEventListener("click", async () => {
  if (!window.confirm("退出后，这台浏览器要重新授权才能发布。")) return;
  await clearAuth();
  showAuth({ kind: "none", message: "预览不用登录。发布前需要用你的 GitHub 授权一次。" });
});

which.addEventListener("change", async () => {
  const next = which.value;
  if (dirty && !window.confirm("切换会丢掉还没发布的修改。")) {
    which.value = editing && slugs.includes(editing) ? editing : "";
    return;
  }
  clearResult();
  sessionStorage.removeItem(DRAFT);
  const url = new URL(window.location.href);
  url.search = "";
  try {
    if (!next) {
      blankNew();
      history.pushState({}, "", url);
    } else {
      url.searchParams.set("slug", next);
      history.pushState({}, "", url);
      await openSlug(next);
    }
  } catch (error) {
    showResult(false, [paragraph(error.message || "没有打开这篇笔记")]);
  }
  schedule(0);
});

for (const input of [titleInput, dateInput, tagsInput, summaryInput, bodyInput]) {
  input.addEventListener("input", () => {
    dirty = true;
    if (input === titleInput) refreshSlugFromTitle();
    clearResult();
    schedule();
  });
}

slugInput.addEventListener("input", () => {
  if (settingSlug || editing) return;
  slugTouched = true;
  dirty = true;
  slugInput.value = slugInput.value.toLowerCase().replace(/\s+/g, "-");
  updateSlugHint();
  clearResult();
  schedule();
});

async function publish() {
  clearResult();
  const problem = problems();
  if (problem) {
    showResult(false, [paragraph(problem)]);
    return;
  }
  if (authState.kind !== "ready") {
    await authorize();
    return;
  }
  const create = !editing;
  const slug = slugInput.value.trim();
  const title = titleInput.value.trim();
  const content = currentSource();
  const message = `${create ? "Publish" : "Update"} note: ${title.replace(/\s+/g, " ").slice(0, 80)}\n\nPublished from the notes editor.`;
  publishButton.disabled = true;
  publishButton.textContent = "正在发布…";
  try {
    const response = await publishNote({
      auth: await reloadAuth(),
      slug,
      content,
      message,
      create,
    });
    sessionStorage.removeItem(DRAFT);
    dirty = false;
    if (create) {
      editing = slug;
      slugInput.readOnly = true;
      slugTouched = true;
      if (!slugs.includes(slug)) {
        slugs.push(slug);
        notes.push({ slug, title, date: dateInput.value, summary: summaryInput.value.trim(), tags: splitTags(tagsInput.value), example });
        fillSelect();
      }
      updateSlugHint();
    }
    const commit = safeGithubUrl(
      response && response.commit && response.commit.html_url,
      "/0zhouzhou0/personal-knowledge-base/commit/",
    );
    const nodes = [
      paragraph("已提交到 main。GitHub Actions 正在编译部署，站点会在完成后更新。"),
      link("https://github.com/0zhouzhou0/personal-knowledge-base/actions", "查看部署进度"),
    ];
    if (commit) nodes.push(link(commit, "查看这次提交"));
    showResult(true, nodes);
  } catch (error) {
    showResult(false, [paragraph(error.message || "没有发布")]);
  } finally {
    publishButton.disabled = false;
    publishButton.textContent = "发布";
  }
}

async function reloadAuth() {
  const auth = await loadAuth();
  if (!auth || !auth.privateKey || !auth.installationId) {
    throw new Error("授权已经失效，请重新授权。");
  }
  return auth;
}

window.addEventListener("popstate", () => {
  const slug = new URLSearchParams(window.location.search).get("slug");
  const job = slug ? openSlug(slug) : Promise.resolve(blankNew());
  job
    .catch((error) => showResult(false, [paragraph(error.message || "没有打开这篇笔记")]))
    .then(() => schedule(0));
});

const boot = (async () => {
  showAuth(await handleRedirect());
  try {
    const res = await fetch("../notes.json");
    if (res.ok) {
      const data = await res.json();
      notes = Array.isArray(data.notes) ? data.notes : [];
      slugs = notes.map((note) => note.slug);
    }
  } catch {
    notes = [];
    slugs = [];
  }
  fillSelect();
  const params = new URLSearchParams(window.location.search);
  const draft = readDraft();
  if (draft && (draft.pendingAuth || (!params.get("slug") && (draft.title || draft.body)))) {
    applyDraft(draft);
    if (draft.pendingAuth) saveDraft(false);
  } else if (params.get("slug")) {
    try {
      await openSlug(params.get("slug"));
    } catch (error) {
      blankNew();
      showResult(false, [paragraph(error.message || "没有打开这篇笔记")]);
    }
  } else {
    blankNew();
  }
  startPreview();
  schedule(0);
})();

boot.catch((error) => {
  showResult(false, [paragraph(error.message || "编辑器没有打开")]);
});
