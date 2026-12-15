#!/usr/bin/env python3
"""Optional one-time CDN migration. Requires Node/npm and network.
Review and test the output before committing; not part of make.
Only run on your own trusted HTML (Tailwind config is executable JS).
"""
import hashlib
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "pdf"
RES = DOCS / "resources"
GOOGLE = re.compile(r'<link\b[^>]*(?:fonts\.googleapis\.com|fonts\.gstatic\.com)[^>]*>\s*', re.I)
TAILWIND = re.compile(r'<script\s+src="https://cdn\.tailwindcss\.com"[^>]*></script>\s*<script>\s*tailwind\.config\s*=\s*([\s\S]*?);\s*</script>', re.I)
KATEX = "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/"
MATHJAX = "https://cdn.jsdelivr.net/npm/mathjax@3/es5/"


def relative(page, target):
    return quote(Path(os.path.relpath(target, page.parent)).as_posix(), safe="/")


def main():
    pages = [p for p in DOCS.rglob("*") if p.is_file()
             and p.suffix.lower() in {".html", ".htm"}
             and not any(s.startswith((".", "_")) for s in p.relative_to(DOCS).parts)
             and p.relative_to(DOCS).parts[0] != "resources"]
    originals = {p: p.read_text(encoding="utf-8") for p in pages}
    pending = {p: s for p, s in originals.items()
               if GOOGLE.search(s) or "cdn.tailwindcss.com" in s or KATEX in s or MATHJAX in s}
    if not pending:
        print("No supported CDN references found.")
        return
    with tempfile.TemporaryDirectory() as temp:
        work = Path(temp)
        subprocess.run(["npm", "install", "--prefix", str(work), "--ignore-scripts",
                        "--no-audit", "--no-fund", "katex@0.16.11",
                        "mathjax@3.2.2", "tailwindcss@3.4.17"], check=True)
        modules = work / "node_modules"
        staged = work / "resources"
        staged.mkdir()
        for package, source, target in (("katex", "dist", "katex-0.16.11"),
                                        ("mathjax", "es5", "mathjax-3.2.2")):
            shutil.copytree(modules / package / source, staged / target)
            shutil.copy2(modules / package / "LICENSE", staged / target / "LICENSE")
        shutil.copy2(modules / "tailwindcss" / "LICENSE", staged / "tailwind-LICENSE")
        compiled = staged / "styles"
        compiled.mkdir()
        input_css = work / "input.css"
        input_css.write_text("@tailwind base;\n@tailwind components;\n@tailwind utilities;\n", encoding="utf-8")
        updated = {}
        for page, old in pending.items():
            content = GOOGLE.sub("", old)
            match = TAILWIND.search(content)
            if "cdn.tailwindcss.com" in content and not match:
                raise RuntimeError(f"Unsupported Tailwind setup: {page}")
            if match:
                config = work / "tailwind.config.cjs"
                source = work / "article.html"
                source.write_text(content, encoding="utf-8")
                config.write_text("module.exports = " + match.group(1) + ";\n", encoding="utf-8")
                name = hashlib.sha256(old.encode()).hexdigest()[:16] + ".css"
                subprocess.run(["node", str(modules / "tailwindcss/lib/cli.js"),
                                "-i", str(input_css), "-c", str(config), "--content", str(source),
                                "-o", str(compiled / name), "--minify"], check=True, cwd=work)
                href = relative(page, RES / "styles" / name)
                content = content[:match.start()] + f'<link rel="stylesheet" href="{href}">' + content[match.end():]
            content = content.replace(KATEX, relative(page, RES / "katex-0.16.11") + "/")
            content = content.replace(MATHJAX, relative(page, RES / "mathjax-3.2.2") + "/")
            updated[page] = content
        # Only alter the working tree after all downloads and CSS compilation succeed.
        shutil.copytree(staged, RES, dirs_exist_ok=True)
        for page, content in updated.items():
            page.write_text(content, encoding="utf-8")
            print("Migrated", page.relative_to(ROOT))
    print("Review git diff and test in a browser offline before committing.")


if __name__ == "__main__":
    main()
