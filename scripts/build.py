#!/usr/bin/env python3
"""Build a catalog of the PDFs and HTML files committed under pdf/.

The owner adds the files. This script copies that folder into the static site
and writes one index card per PDF or HTML file. The card links straight at
the file. The date on the card is the day the file was first added to git,
in Asia/Shanghai. Other files in the folder are copied too, so an HTML page
can use a stylesheet or an image next to it.
"""

from __future__ import annotations

import shutil
import subprocess
from datetime import datetime
from pathlib import Path
from urllib.parse import quote
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent.parent
PDF_DIR = ROOT / "pdf"
PUBLIC = ROOT / "public"
SHANGHAI = ZoneInfo("Asia/Shanghai")
CARD_SUFFIXES = {".pdf", ".html", ".htm"}
RESOURCE_DIR = "resources"


def upload_date(path: Path) -> str:
    rel = path.relative_to(ROOT).as_posix()
    try:
        out = subprocess.check_output(
            ["git", "log", "--follow", "--diff-filter=A", "--format=%aI", "--", rel],
            cwd=ROOT,
            text=True,
            stderr=subprocess.DEVNULL,
        )
    except (subprocess.CalledProcessError, FileNotFoundError):
        out = ""
    stamps = [line.strip() for line in out.splitlines() if line.strip()]
    if stamps:
        earliest = min(datetime.fromisoformat(stamp) for stamp in stamps)
        return earliest.astimezone(SHANGHAI).date().isoformat()
    return datetime.fromtimestamp(path.stat().st_mtime, SHANGHAI).date().isoformat()


def is_hidden(rel: Path) -> bool:
    return any(part.startswith((".", "_")) for part in rel.parts)


def discover() -> tuple[list[dict], list[Path]]:
    if not PDF_DIR.is_dir():
        return [], []
    cards = []
    extras = []
    for path in PDF_DIR.rglob("*"):
        if not path.is_file():
            continue
        rel = path.relative_to(PDF_DIR)
        if is_hidden(rel):
            continue
        suffix = path.suffix.lower()
        if suffix == ".pdf":
            with path.open("rb") as handle:
                if handle.read(5) != b"%PDF-":
                    raise SystemExit(f"{path.relative_to(ROOT)} is not a PDF")
        if suffix in CARD_SUFFIXES and rel.parts[0] != RESOURCE_DIR:
            cards.append(
                {
                    "rel": rel.as_posix(),
                    "name": rel.stem,
                "category": rel.parts[0] if len(rel.parts) > 1 else "",
                "folder": rel.parent.as_posix() if len(rel.parts) > 1 else "",
                "format": "PDF" if suffix == ".pdf" else "HTML",
                    "date": upload_date(path),
                    "path": path,
                }
            )
        else:
            extras.append(path)
    cards.sort(key=lambda item: item["name"])
    cards.sort(key=lambda item: item["date"], reverse=True)
    return cards, extras


def esc(value: str) -> str:
    return (
        value.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )


def href_for(rel: str) -> str:
    return "pdf/" + "/".join(quote(part) for part in rel.split("/"))


def write_index(items: list[dict]) -> None:
    cards = []
    categories = sorted({item["category"] for item in items if item["category"]})
    if any(not item["category"] for item in items):
        categories.append("")
    options = ['<option value="all">全部分类</option>']
    for category in categories:
        options.append(f'<option value="folder:{esc(category)}">{esc(category or "未分类")}</option>')
    category_options = "\n".join(options)
    for item in items:
        cards.append(
            f'        <li data-category="folder:{esc(item["category"])}">\n'
            f'          <a href="{href_for(item["rel"])}">\n'
            f'            <span class="kicker"><span class="tag">{esc(item["format"])}</span> '
            f'{esc(item["folder"] or "未分类")} · {esc(item["date"])}</span>\n'
            f'            <span class="name">{esc(item["name"])}</span>\n'
            "          </a>\n"
            "        </li>"
        )
    listing = "\n".join(cards)
    html = f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f6f9f7">
  <title>笔记 · Zhongjie Yang</title>
  <link rel="stylesheet" href="assets/site.css">
  <script defer src="assets/catalog.js"></script>
</head>
<body>
  <div class="wrap">
    <header class="bar">
      <a class="brand" href="index.html">Zhongjie Yang</a>
      <span class="brand-sub">笔记</span>
    </header>
    <main>
      <section class="intro">
        <p class="eyebrow">Notes / 知识库</p>
        <h1>把读过的，留成能回看的。</h1>
        <p class="lede">个人知识库。这里列出仓库里的 PDF 和网页，点开即可阅读。</p>
      </section>
      <section class="filters" id="filters" hidden aria-label="文档筛选">
        <label for="search">搜索标题或文件夹</label>
        <input id="search" type="search" placeholder="例如：泰勒、自动控制" autocomplete="off">
        <label for="category">学科分类</label>
        <select id="category">
{category_options}
        </select>
      </section>
      <p class="result-count" id="result-count" aria-live="polite">共 {len(items)} 篇文档</p>
      <p id="empty-result" hidden>没有匹配的文档。</p>
      <ol class="catalog" id="catalog">
{listing}
      </ol>
    </main>
    <footer class="colophon">文件目录</footer>
  </div>
</body>
</html>
"""
    (PUBLIC / "index.html").write_text(html, encoding="utf-8")


def install_assets() -> None:
    target = PUBLIC / "assets"
    target.mkdir(parents=True, exist_ok=True)
    for name in ("site.css", "catalog.js"):
        shutil.copy2(ROOT / "web" / name, target / name)


def copy_file(path: Path, rel: str) -> None:
    dest = PUBLIC / "pdf" / rel
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(path, dest)


def copy_files(cards: list[dict], extras: list[Path]) -> None:
    (PUBLIC / "pdf").mkdir(parents=True, exist_ok=True)
    for item in cards:
        copy_file(item["path"], item["rel"])
    for path in extras:
        copy_file(path, path.relative_to(PDF_DIR).as_posix())


def main() -> None:
    cards, extras = discover()
    if PUBLIC.exists():
        shutil.rmtree(PUBLIC)
    PUBLIC.mkdir()
    copy_files(cards, extras)
    install_assets()
    write_index(cards)
    index = PUBLIC / "index.html"
    css = (PUBLIC / "assets" / "site.css").read_text(encoding="utf-8")
    if (PUBLIC / "fonts").exists() or "@font-face" in css or "../fonts/" in css:
        raise SystemExit("published site must not ship webfonts")
    if (PUBLIC / "write").exists() or (PUBLIC / "notes").exists():
        raise SystemExit("published site must only be the catalog and the uploaded files")
    text = index.read_text(encoding="utf-8")
    if "写笔记" in text or "↗" in text:
        raise SystemExit("catalog still points at the editor")
    for item in cards:
        linked = href_for(item["rel"])
        if linked not in text:
            raise SystemExit(f"catalog is missing {item['rel']}")
        copied = PUBLIC / "pdf" / item["rel"]
        if not copied.is_file():
            raise SystemExit(f"copied file missing: {item['rel']}")
    for path in extras:
        rel = path.relative_to(PDF_DIR).as_posix()
        if not (PUBLIC / "pdf" / rel).is_file():
            raise SystemExit(f"copied file missing: {rel}")
        if href_for(rel) in text:
            raise SystemExit(f"{rel} should not have its own card")
    print(f"indexed {len(cards)} file{'s' if len(cards) != 1 else ''}")
    print(f"index {index.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
