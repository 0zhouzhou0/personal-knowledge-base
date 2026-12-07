#!/usr/bin/env python3
"""Build a catalog of the PDFs committed under pdf/.

The owner adds the files. This script copies them into the static site and
writes one index card per file. The card links straight at the PDF. The date
on the card is the day the file was first added to git, in Asia/Shanghai.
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


def discover() -> list[dict]:
    if not PDF_DIR.is_dir():
        return []
    found = []
    for path in PDF_DIR.rglob("*"):
        if not path.is_file() or path.suffix.lower() != ".pdf":
            continue
        rel = path.relative_to(PDF_DIR)
        if any(part.startswith((".", "_")) for part in rel.parts):
            continue
        with path.open("rb") as handle:
            if handle.read(5) != b"%PDF-":
                raise SystemExit(f"{path.relative_to(ROOT)} is not a PDF")
        found.append(
            {
                "rel": rel.as_posix(),
                "name": rel.with_suffix("").as_posix(),
                "date": upload_date(path),
                "path": path,
            }
        )
    found.sort(key=lambda item: item["name"])
    found.sort(key=lambda item: item["date"], reverse=True)
    return found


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
    for item in items:
        cards.append(
            "        <li>\n"
            f'          <a href="{href_for(item["rel"])}">\n'
            f'            <span class="kicker">{esc(item["date"])}</span>\n'
            f'            <span class="name">{esc(item["name"])}</span>\n'
            '            <span class="arrow" aria-hidden="true">↗</span>\n'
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
        <p class="lede">个人知识库。这里列出仓库里的 PDF，点开即可阅读。</p>
      </section>
      <ol class="catalog">
{listing}
      </ol>
    </main>
    <footer class="colophon">PDF 目录</footer>
  </div>
</body>
</html>
"""
    (PUBLIC / "index.html").write_text(html, encoding="utf-8")


def install_assets() -> None:
    target = PUBLIC / "assets"
    target.mkdir(parents=True, exist_ok=True)
    shutil.copy2(ROOT / "web" / "site.css", target / "site.css")


def copy_pdfs(items: list[dict]) -> None:
    dest_root = PUBLIC / "pdf"
    dest_root.mkdir(parents=True, exist_ok=True)
    for item in items:
        dest = dest_root / item["rel"]
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(item["path"], dest)


def main() -> None:
    items = discover()
    if PUBLIC.exists():
        shutil.rmtree(PUBLIC)
    PUBLIC.mkdir()
    copy_pdfs(items)
    install_assets()
    write_index(items)
    index = PUBLIC / "index.html"
    css = (PUBLIC / "assets" / "site.css").read_text(encoding="utf-8")
    if (PUBLIC / "fonts").exists() or "@font-face" in css or "../fonts/" in css:
        raise SystemExit("published site must not ship webfonts")
    if (PUBLIC / "write").exists() or (PUBLIC / "notes").exists():
        raise SystemExit("published site must only be the catalog and the PDFs")
    text = index.read_text(encoding="utf-8")
    if "写笔记" in text or "text.html" in text or ".svg" in text:
        raise SystemExit("catalog still points at the editor or a reader page")
    for item in items:
        linked = href_for(item["rel"])
        if linked not in text:
            raise SystemExit(f"catalog is missing {item['rel']}")
        if not (PUBLIC / "pdf" / item["rel"]).is_file():
            raise SystemExit(f"copied PDF missing: {item['rel']}")
    print(f"indexed {len(items)} pdf{'s' if len(items) != 1 else ''}")
    print(f"index {index.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
