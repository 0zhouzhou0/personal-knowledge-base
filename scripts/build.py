#!/usr/bin/env python3
"""Compile every note to PDF and write a small static site around it.

The script is the only build entrypoint. It installs the pinned Typst
binary when 0.15.1 is not already on PATH, downloads the CJK fonts for
compilation, and writes the catalog plus a PDF reading page to public/.
"""

from __future__ import annotations

import hashlib
import json
import os
import platform
import re
import shutil
import subprocess
import sys
import tarfile
import urllib.request
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
FONTS = ROOT / "fonts"
TOOLS = ROOT / ".tools"
NOTES = ROOT / "notes"

TYPST_VERSION = "0.15.1"
TYPST_URL = (
    "https://github.com/typst/typst/releases/download/"
    f"v{TYPST_VERSION}/typst-x86_64-unknown-linux-musl.tar.xz"
)
TYPST_SHA256 = "a6d077d0a95eed5a2eba715b2dae06be954f624ccbf85758a03f389ded33118c"

# Pinned commits of google/fonts. SIL Open Font License.
FONTS_SPEC = (
    {
        "file": "NotoSerifSC-VF.ttf",
        "url": (
            "https://raw.githubusercontent.com/google/fonts/"
            "2e61f4355afd22b801791b0df176065082423b87/"
            "ofl/notoserifsc/NotoSerifSC%5Bwght%5D.ttf"
        ),
        "sha256": "050080d9255a86808f2945bffac582b31ef32bc36411ce29563b4961670c66f9",
    },
    {
        "file": "NotoSansSC-VF.ttf",
        "url": (
            "https://raw.githubusercontent.com/google/fonts/"
            "2894aab31764f10f29c421bdfd2340d3b382d384/"
            "ofl/notosanssc/NotoSansSC%5Bwght%5D.ttf"
        ),
        "sha256": "a3041811a78c361b1de50f953c805e0244951c21c5bd412f7232ef0d899af0da",
    },
)

GLYPH_MARKERS = (
    "missing glyph",
    "unknown font family",
    "no font could cover",
    "could not find font",
)


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def download(url: str, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    request = urllib.request.Request(url, headers={"User-Agent": "knowledge-base-build"})
    with urllib.request.urlopen(request, timeout=180) as response, tmp.open("wb") as handle:
        shutil.copyfileobj(response, handle)
    tmp.replace(dest)


def ensure_file(path: Path, url: str, digest: str) -> None:
    if path.exists() and sha256(path) == digest:
        return
    print(f"downloading {path.name}")
    download(url, path)
    got = sha256(path)
    if got != digest:
        path.unlink(missing_ok=True)
        raise SystemExit(f"checksum mismatch for {path.name}: {got}")


def typst_version(binary: Path) -> str:
    out = subprocess.check_output([str(binary), "--version"], text=True)
    return out.strip()


def ensure_typst() -> Path:
    found = shutil.which("typst")
    if found:
        binary = Path(found)
        if TYPST_VERSION in typst_version(binary):
            return binary
    if platform.system() != "Linux" or platform.machine() != "x86_64":
        raise SystemExit(
            "Typst "
            + TYPST_VERSION
            + " is not on PATH. The pinned installer covers Linux x86_64; "
            + "install Typst "
            + TYPST_VERSION
            + " and re-run make."
        )
    archive = TOOLS / "typst.tar.xz"
    ensure_file(archive, TYPST_URL, TYPST_SHA256)
    dest = TOOLS / "typst-extract"
    if dest.exists():
        shutil.rmtree(dest)
    dest.mkdir(parents=True)
    with tarfile.open(archive, "r:xz") as bundle:
        bundle.extractall(dest)
    binaries = list(dest.rglob("typst"))
    if not binaries:
        raise SystemExit("Typst archive did not contain a binary")
    installed = TOOLS / "typst"
    shutil.copy2(binaries[0], installed)
    installed.chmod(0o755)
    if TYPST_VERSION not in typst_version(installed):
        raise SystemExit(f"installed Typst is {typst_version(installed)}, want {TYPST_VERSION}")
    return installed


def ensure_fonts() -> None:
    FONTS.mkdir(parents=True, exist_ok=True)
    for spec in FONTS_SPEC:
        ensure_file(FONTS / spec["file"], spec["url"], spec["sha256"])


def ensure_sample_png(typst: Path) -> None:
    """Rasterize the committed SVG so the PNG embed check has a real file."""
    png = ROOT / "assets" / "rc-lowpass.png"
    if png.exists() and png.stat().st_size > 2000:
        return
    source = TOOLS / "rasterize-rc.typ"
    source.parent.mkdir(parents=True, exist_ok=True)
    source.write_text(
        '#set page(width: auto, height: auto, margin: 6pt)\n'
        '#image("/assets/rc-lowpass.svg")\n',
        encoding="utf-8",
    )
    run(
        typst,
        [
            "compile",
            "--root",
            str(ROOT),
            "--font-path",
            str(FONTS),
            "--ignore-system-fonts",
            "--format",
            "png",
            "--ppi",
            "140",
            str(source),
            str(png),
        ],
    )


def run(typst: Path, args: list[str]) -> str:
    proc = subprocess.run(
        [str(typst), *args],
        cwd=ROOT,
        text=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    if proc.stdout:
        print(proc.stdout, end="" if proc.stdout.endswith("\n") else "\n")
    if proc.stderr:
        print(proc.stderr, end="" if proc.stderr.endswith("\n") else "\n", file=sys.stderr)
    lowered = proc.stderr.lower()
    bad = [line for line in proc.stderr.splitlines() if any(m in line.lower() for m in GLYPH_MARKERS)]
    if proc.returncode != 0:
        raise SystemExit(f"typst failed ({proc.returncode}): {' '.join(args[-2:])}")
    if bad:
        raise SystemExit("font check failed:\n" + "\n".join(bad))
    if "unknown font" in lowered:
        raise SystemExit("font check failed")
    return proc.stderr


def extract_args(text: str, path: Path) -> str:
    marker = "#show: note.with("
    start = text.find(marker)
    if start < 0:
        raise SystemExit(f"{path}: missing #show: note.with(...)")
    i = start + len(marker)
    depth = 1
    out: list[str] = []
    while i < len(text):
        char = text[i]
        if char == '"':
            out.append(char)
            i += 1
            while i < len(text):
                out.append(text[i])
                if text[i] == '"' and text[i - 1] != "\\":
                    i += 1
                    break
                i += 1
            continue
        if char == "(":
            depth += 1
        elif char == ")":
            depth -= 1
            if depth == 0:
                return "".join(out)
        out.append(char)
        i += 1
    raise SystemExit(f"{path}: unterminated note.with(...)")


def parse_note(path: Path) -> dict:
    text = path.read_text(encoding="utf-8")
    body = extract_args(text, path)
    fields: dict[str, object] = {}
    for key, value in re.findall(r"(\w+)\s*:\s*\"((?:\\.|[^\"\\])*)\"", body):
        fields[key] = (
            value.replace("\\n", "\n").replace('\\"', '"').replace("\\\\", "\\")
        )
    for key, value in re.findall(r"(\w+)\s*:\s*(true|false)\b", body):
        fields[key] = value == "true"
    tags = re.search(r"tags\s*:\s*\(([^)]*)\)", body)
    if tags:
        fields["tags"] = re.findall(r"\"((?:\\.|[^\"\\])*)\"", tags.group(1))
    else:
        fields["tags"] = []
    if "title" not in fields:
        raise SystemExit(f"{path}: frontmatter needs a title")
    rel = path.relative_to(NOTES).with_suffix("")
    fields["slug"] = rel.as_posix()
    fields["date"] = str(fields.get("date") or "")
    fields["summary"] = str(fields.get("summary") or "")
    fields["example"] = bool(fields.get("example") or False)
    return fields


def discover() -> list[dict]:
    files = [
        path
        for path in NOTES.rglob("*.typ")
        if path.is_file() and not any(part.startswith("_") for part in path.relative_to(NOTES).parts)
        and not path.name.startswith("_")
    ]
    notes = [parse_note(path) for path in files]
    notes.sort(key=lambda note: (note["date"], note["slug"]), reverse=True)
    return notes


def esc(value: str) -> str:
    return (
        value.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )


def compile_note(typst: Path, note: dict) -> None:
    slug = note["slug"]
    source = NOTES / f"{slug}.typ"
    pdf_path = PUBLIC / "pdf" / f"{slug}.pdf"
    pdf_path.parent.mkdir(parents=True, exist_ok=True)
    run(
        typst,
        [
            "compile",
            "--root",
            str(ROOT),
            "--font-path",
            str(FONTS),
            "--ignore-system-fonts",
            str(source),
            str(pdf_path),
        ],
    )
    if pdf_path.stat().st_size < 2000:
        raise SystemExit(f"PDF looks empty: {pdf_path}")


def prefix(slug: str) -> str:
    return "../" * (slug.count("/") + 2)


def write_note_page(note: dict) -> None:
    slug = note["slug"]
    up = prefix(slug)
    title = esc(str(note["title"]))
    pdf = f"{up}pdf/{esc(slug)}.pdf"
    page_dir = PUBLIC / "notes" / slug
    page_dir.mkdir(parents=True, exist_ok=True)
    html = f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f6f9f7">
  <title>{title} · Zhongjie Yang</title>
  <link rel="stylesheet" href="{up}assets/site.css">
</head>
<body class="reading">
  <div class="wrap wide read">
    <header class="bar">
      <a class="brand" href="{up}index.html">Zhongjie Yang</a>
      <span class="brand-sub">笔记</span>
      <span class="current">{title}</span>
      <nav class="tools">
        <a href="{up}index.html">目录</a>
        <a href="{pdf}">PDF</a>
        <a href="{up}write/?slug={quote(slug, safe='')}">编辑</a>
      </nav>
    </header>
    <object class="pdf" data="{pdf}" type="application/pdf" aria-label="{title}">
      <p class="pdf-fallback"><a href="{pdf}">打开 PDF</a></p>
    </object>
  </div>
</body>
</html>
"""
    (page_dir / "index.html").write_text(html, encoding="utf-8")


def write_index(notes: list[dict]) -> None:
    items = []
    for note in notes:
        bits = []
        if note["example"]:
            bits.append('<span class="tag">示例</span>')
        meta = []
        if note["date"]:
            meta.append(esc(note["date"]))
        tags = note["tags"] if isinstance(note["tags"], list) else []
        meta.extend(esc(tag) for tag in tags if tag != "示例")
        if meta:
            bits.append(" · ".join(meta))
        items.append(
            "        <li>\n"
            f'          <a href="notes/{esc(note["slug"])}/index.html">\n'
            f'            <span class="kicker">{" ".join(bits)}</span>\n'
            f'            <span class="name">{esc(note["title"])}</span>\n'
            f'            <span class="sum">{esc(note["summary"])}</span>\n'
            '            <span class="arrow" aria-hidden="true">↗</span>\n'
            "          </a>\n"
            "        </li>"
        )
    html = f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f6f9f7">
  <title>笔记 · Zhongjie Yang</title>
  <link rel="stylesheet" href="assets/site.css">
</head>
<body>
  <div class="wrap">
    <header class="bar">
      <a class="brand" href="index.html">Zhongjie Yang</a>
      <span class="brand-sub">笔记</span>
      <a class="write-entry" href="write/">写笔记</a>
    </header>
    <main>
      <section class="intro">
        <p class="eyebrow">Notes / 知识库</p>
        <h1>把读过的，留成能回看的。</h1>
        <p class="lede">个人知识库。源文件是 Typst，这一页是生成的目录。</p>
      </section>
      <ol class="catalog">
{os.linesep.join(items)}
      </ol>
    </main>
    <footer class="colophon">Typst 排版 · 静态页面</footer>
  </div>
</body>
</html>
"""
    (PUBLIC / "index.html").write_text(html, encoding="utf-8")


def install_assets() -> None:
    target = PUBLIC / "assets"
    target.mkdir(parents=True, exist_ok=True)
    shutil.copy2(ROOT / "web" / "site.css", target / "site.css")


def install_editor() -> None:
    source = ROOT / "web" / "write"
    if not source.is_dir():
        raise SystemExit("web/write is missing")
    target = PUBLIC / "write"
    if target.exists():
        shutil.rmtree(target)
    target.mkdir(parents=True)
    allowed = {".html", ".css", ".js"}
    copied = False
    for path in sorted(source.iterdir()):
        if not path.is_file() or path.suffix.lower() not in allowed:
            continue
        if path.name.startswith("_") or ".test." in path.name:
            continue
        text = path.read_text(encoding="utf-8")
        if "@font-face" in text or "../fonts/" in text:
            raise SystemExit(f"{path.relative_to(ROOT)} must not ship webfonts")
        shutil.copy2(path, target / path.name)
        copied = True
    if not copied or not (target / "index.html").is_file():
        raise SystemExit("editor page was not copied")


def write_catalog(notes: list[dict]) -> None:
    payload = {
        "notes": [
            {
                "slug": note["slug"],
                "title": note["title"],
                "date": note["date"],
                "summary": note["summary"],
                "tags": note["tags"],
                "example": note["example"],
            }
            for note in notes
        ]
    }
    (PUBLIC / "notes.json").write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )


def compile_embed_check(typst: Path) -> None:
    dest = PUBLIC / "pdf" / "embed-check.pdf"
    dest.parent.mkdir(parents=True, exist_ok=True)
    run(
        typst,
        [
            "compile",
            "--root",
            str(ROOT),
            "--font-path",
            str(FONTS),
            "--ignore-system-fonts",
            str(ROOT / "tests" / "embed.typ"),
            str(dest),
        ],
    )
    if dest.stat().st_size < 3000:
        raise SystemExit("embed check PDF is unexpectedly small")


def main() -> None:
    if not NOTES.is_dir():
        raise SystemExit("notes/ is missing")
    ensure_fonts()
    typst = ensure_typst()
    print(typst_version(typst))
    ensure_sample_png(typst)
    if PUBLIC.exists():
        shutil.rmtree(PUBLIC)
    PUBLIC.mkdir()
    notes = discover()
    if not notes:
        raise SystemExit("no notes found")
    for note in notes:
        compile_note(typst, note)
        write_note_page(note)
        print(f"built {note['slug']}")
    compile_embed_check(typst)
    install_assets()
    install_editor()
    write_index(notes)
    write_catalog(notes)
    index = PUBLIC / "index.html"
    sample = PUBLIC / "pdf" / "example-first-order-lag.pdf"
    if not index.exists() or not sample.exists():
        raise SystemExit("site index or sample PDF missing")
    index_html = index.read_text(encoding="utf-8")
    if "写笔记" not in index_html or 'href="write/"' not in index_html:
        raise SystemExit("catalog is missing the editor link")
    catalog = json.loads((PUBLIC / "notes.json").read_text(encoding="utf-8"))
    if not catalog.get("notes"):
        raise SystemExit("notes.json is empty")
    for item in catalog["notes"]:
        if "body" in item or item.get("slug") == "journal-2024":
            raise SystemExit("notes.json has unexpected content")
    editor = (PUBLIC / "write" / "index.html").read_text(encoding="utf-8")
    if "用 GitHub 授权" not in editor or "gh-manifest" not in editor:
        raise SystemExit("editor page is missing publish controls")
    css = (PUBLIC / "assets" / "site.css").read_text(encoding="utf-8")
    if (PUBLIC / "fonts").exists() or "@font-face" in css or "../fonts/" in css:
        raise SystemExit("published site must not ship webfonts")
    if list((PUBLIC / "notes").rglob("text.html")) or list((PUBLIC / "notes").rglob("*.svg")):
        raise SystemExit("published notes must not include text.html or SVG pages")
    for path in [index, *(PUBLIC / "notes").rglob("index.html")]:
        text = path.read_text(encoding="utf-8")
        if "文本版" in text or "text.html" in text:
            raise SystemExit(f"{path.relative_to(ROOT)} still links the text page")
    for path in (PUBLIC / "notes").rglob("index.html"):
        text = path.read_text(encoding="utf-8")
        if "<object" not in text or ".pdf" not in text:
            raise SystemExit(f"{path.relative_to(ROOT)} does not present the PDF")
    print(f"index {index.relative_to(ROOT)}")
    print(f"pdf   {sample.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
