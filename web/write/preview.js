// In-browser Typst 0.15.1 preview. WASM, text fonts, and CJK fonts load from
// CDNs when the editor opens. Nothing here is copied into the published site.

import { createTypstCompiler, CompileFormatEnum } from "https://cdn.jsdelivr.net/npm/@myriaddreamin/typst.ts@0.8.0-rc4/dist/esm/compiler.mjs";
import {
  loadFonts,
  withAccessModel,
  withPackageRegistry,
} from "https://cdn.jsdelivr.net/npm/@myriaddreamin/typst.ts@0.8.0-rc4/dist/esm/options.init.mjs";
import { MemoryAccessModel } from "https://cdn.jsdelivr.net/npm/@myriaddreamin/typst.ts@0.8.0-rc4/dist/esm/fs/memory.mjs";

const COMPILER_JS =
  "https://cdn.jsdelivr.net/npm/@myriaddreamin/typst-ts-web-compiler@0.8.0-rc4/pkg/wasm-pack-shim.mjs";
const COMPILER_WASM =
  "https://cdn.jsdelivr.net/npm/@myriaddreamin/typst-ts-web-compiler@0.8.0-rc4/pkg/typst_ts_web_compiler_bg.wasm";
const TEXT_FONTS = "https://cdn.jsdelivr.net/gh/typst/typst-assets@v0.15.1/files/fonts/";
const CJK_FONTS = [
  "https://raw.githubusercontent.com/google/fonts/2e61f4355afd22b801791b0df176065082423b87/ofl/notoserifsc/NotoSerifSC%5Bwght%5D.ttf",
  "https://raw.githubusercontent.com/google/fonts/2894aab31764f10f29c421bdfd2340d3b382d384/ofl/notosanssc/NotoSansSC%5Bwght%5D.ttf",
];
const RAW = "https://raw.githubusercontent.com/0zhouzhou0/personal-knowledge-base/main";

const ASSET_RE = /["'](\/assets\/[A-Za-z0-9._/-]+)["']/g;
const PKG_RE = /@preview\/([A-Za-z0-9_-]+):(\d+\.\d+\.\d+)/g;

let statusSink = () => {};
export function onPreviewStatus(fn) {
  statusSink = fn;
}
function status(text) {
  statusSink(text);
}

class PreviewPackages {
  constructor(access) {
    this.access = access;
    this.blobs = new Map();
    this.unpacked = new Map();
  }

  key(spec) {
    return `${spec.namespace}/${spec.name}/${spec.version}`;
  }

  url(spec) {
    return `https://packages.typst.org/preview/${spec.name}-${spec.version}.tar.gz`;
  }

  async prefetch(spec) {
    const key = this.key(spec);
    if (this.blobs.has(key) || spec.namespace !== "preview") return;
    const res = await fetch(this.url(spec));
    if (!res.ok) throw new Error(`读不到宏包 ${spec.name}:${spec.version}`);
    this.blobs.set(key, new Uint8Array(await res.arrayBuffer()));
  }

  pullSync(spec) {
    const key = this.key(spec);
    if (this.blobs.has(key)) return this.blobs.get(key);
    const request = new XMLHttpRequest();
    request.overrideMimeType("text/plain; charset=x-user-defined");
    request.open("GET", this.url(spec), false);
    request.send(null);
    if (request.status !== 200) return undefined;
    const text = request.responseText || request.response;
    const data = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i += 1) data[i] = text.charCodeAt(i) & 0xff;
    this.blobs.set(key, data);
    return data;
  }

  resolve(spec, context) {
    if (!spec || spec.namespace !== "preview") return undefined;
    const key = this.key(spec);
    if (this.unpacked.has(key)) return this.unpacked.get(key);
    const data = this.pullSync(spec);
    if (!data) return undefined;
    const dir = `/@memory/fetch/packages/${spec.namespace}/${spec.name}/${spec.version}`;
    const entries = [];
    context.untar(data, (path, bytes, mtime) => {
      const clean = String(path || "")
        .replace(/^\.\/+/, "")
        .replace(/^\/+/, "");
      if (!clean || clean.includes("..") || !bytes) return;
      entries.push([`${dir}/${clean}`, bytes, new Date(mtime)]);
    });
    for (const [path, bytes, mtime] of entries) this.access.insertFile(path, bytes, mtime);
    this.unpacked.set(key, dir);
    return dir;
  }
}

function packageSpecs(text) {
  const specs = [];
  const seen = new Set();
  for (const match of String(text || "").matchAll(PKG_RE)) {
    const spec = { namespace: "preview", name: match[1], version: match[2] };
    const key = `${spec.name}-${spec.version}`;
    if (seen.has(key)) continue;
    seen.add(key);
    specs.push(spec);
  }
  return specs;
}

function assetPaths(text) {
  const paths = [];
  const seen = new Set();
  for (const match of String(text || "").matchAll(ASSET_RE)) {
    const path = match[1];
    if (seen.has(path) || path.includes("..")) continue;
    seen.add(path);
    paths.push(path);
  }
  return paths;
}

async function repoText(path) {
  const res = await fetch(`${RAW}/${path}`);
  if (!res.ok) throw new Error(`读不到模板 ${path}`);
  return res.text();
}

async function repoBytes(path) {
  const res = await fetch(`${RAW}${path}`);
  if (!res.ok) throw new Error(`读不到 ${path}`);
  return new Uint8Array(await res.arrayBuffer());
}

let compiler = null;
let registry = null;
let templates = null;
const assets = new Map();
let ready = null;
let chain = Promise.resolve();

export function startPreview() {
  if (ready) return ready;
  ready = (async () => {
    status("正在加载 Typst 和中文字体…");
    const access = new MemoryAccessModel();
    registry = new PreviewPackages(access);
    const [note, figures] = await Promise.all([
      repoText("template/note.typ"),
      repoText("template/figures.typ"),
    ]);
    templates = { note, figures };
    const specs = packageSpecs(`${note}\n${figures}`);
    compiler = createTypstCompiler();
    await Promise.all([
      compiler.init({
        getWrapper: () => import(COMPILER_JS),
        getModule: () => COMPILER_WASM,
        beforeBuild: [
          withAccessModel(access),
          withPackageRegistry(registry),
          loadFonts(CJK_FONTS, {
            assets: ["text"],
            assetUrlPrefix: { text: TEXT_FONTS },
          }),
        ],
      }),
      ...specs.map((spec) => registry.prefetch(spec)),
    ]);
    status("预览已准备好");
  })();
  ready.catch((error) => {
    status(error.message || "预览加载失败");
  });
  return ready;
}

function formatDiag(item) {
  if (typeof item === "string") return item;
  if (!item) return "";
  const where = [item.path, item.range].filter(Boolean).join(":");
  const severity = item.severity || "error";
  return `${severity}: ${where} ${item.message || ""}`.trim();
}

async function compileOnce(source) {
  await startPreview();
  const specs = packageSpecs(source);
  await Promise.all(specs.map((spec) => registry.prefetch(spec)));
  const wanted = assetPaths(`${templates.note}\n${templates.figures}\n${source}`);
  await Promise.all(
    wanted.map(async (path) => {
      if (!assets.has(path)) assets.set(path, await repoBytes(path));
    }),
  );
  compiler.resetShadow();
  compiler.addSource("/template/note.typ", templates.note);
  compiler.addSource("/template/figures.typ", templates.figures);
  for (const [path, bytes] of assets) {
    if (wanted.includes(path)) compiler.mapShadow(path, bytes);
  }
  compiler.addSource("/main.typ", source);
  const out = await compiler.runWithWorld({ mainFilePath: "/main.typ", root: "/" }, (world) =>
    world.pdf({ diagnostics: "full" }),
  );
  await compiler.evictCache(10);
  const raw = out && out.diagnostics ? out.diagnostics : [];
  const diagnostics = (Array.isArray(raw) ? raw : [String(raw)]).map(formatDiag).filter(Boolean);
  let pdf = null;
  if (out && out.result) {
    pdf = out.result instanceof Uint8Array ? out.result : new Uint8Array(out.result);
  }
  return { pdf, diagnostics };
}

export function compileNote(source) {
  const run = chain.then(() => compileOnce(source));
  chain = run.then(
    () => {},
    () => {},
  );
  return run;
}
