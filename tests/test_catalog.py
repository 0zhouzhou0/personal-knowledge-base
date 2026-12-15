import importlib.util
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("build", Path(__file__).parents[1] / "scripts" / "build.py")
build = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build)


class CatalogTest(unittest.TestCase):
    def test_folders_and_resources(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            docs = root / "pdf"
            public = root / "public"
            public.mkdir()
            files = {
                "数学/高数/极限.html": "<html></html>",
                "控制/一阶系统.pdf": "%PDF-1.7",
                "根目录.html": "<html></html>",
                "resources/帮助.html": "<html></html>",
                "数学/图.svg": "<svg/>",
                "_草稿/隐藏.html": "<html></html>",
            }
            for rel, content in files.items():
                path = docs / rel
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(content, encoding="utf-8")
            with patch.multiple(build, ROOT=root, PDF_DIR=docs, PUBLIC=public), patch.object(build, "upload_date", return_value="2026-12-15"):
                cards, extras = build.discover()
                by_name = {card["name"]: card for card in cards}
                self.assertEqual(set(by_name), {"极限", "一阶系统", "根目录"})
                self.assertEqual(by_name["极限"]["category"], "数学")
                self.assertEqual(by_name["极限"]["folder"], "数学/高数")
                self.assertEqual(by_name["根目录"]["category"], "")
                self.assertEqual(by_name["一阶系统"]["format"], "PDF")
                build.copy_files(cards, extras)
                build.write_index(cards)
                page = (public / "index.html").read_text(encoding="utf-8")
                self.assertIn('data-category="folder:数学"', page)
                self.assertIn("未分类", page)
                self.assertIn(build.href_for("数学/高数/极限.html"), page)
                self.assertNotIn(build.href_for("resources/帮助.html"), page)
                self.assertTrue((public / "pdf/resources/帮助.html").is_file())
                self.assertTrue((public / "pdf/数学/图.svg").is_file())
                self.assertFalse((public / "pdf/_草稿").exists())


if __name__ == "__main__":
    unittest.main()
