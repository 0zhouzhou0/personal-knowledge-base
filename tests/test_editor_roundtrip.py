"""The site builder accepts a note written by the editor."""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import build  # noqa: E402


def test_roundtrip() -> None:
    text = subprocess.check_output(
        ["node", str(ROOT / "tests" / "editor-note.test.mjs"), "--emit"],
        cwd=ROOT,
        text=True,
    )
    marker = '#import "/template/note.typ"'
    source = text[text.index(marker) :]
    path = ROOT / "notes" / "_editor_roundtrip.typ"
    path.write_text(source, encoding="utf-8")
    try:
        note = build.parse_note(path)
    finally:
        path.unlink(missing_ok=True)
    assert note["title"] == '他说"你好"'
    assert note["date"] == "2026-12-06"
    assert note["summary"] == "一行摘要"
    assert note["example"] is False
    assert note["tags"] == ["控制", "滤波"]
    assert note["slug"].startswith("_")


if __name__ == "__main__":
    test_roundtrip()
    print("roundtrip ok")
