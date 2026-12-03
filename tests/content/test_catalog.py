from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest


sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tools"))

from check_content import validate
from import_content import import_catalog, study_items


class CatalogTests(unittest.TestCase):
    def test_import_reads_json_without_running_scripts(self):
        html = br"""
            <p>const DATA = ["ignore markup"];</p>
            <script>
            const DATA = [{"name": "a ] <\/script> b"}];
            throw new Error("this JavaScript must never execute");
            </script>
        """
        self.assertEqual(study_items(html, is_html=True), [{"name": "a ] </script> b"}])

    def test_fixture_cannot_pass_study_validation(self):
        with TemporaryDirectory() as path:
            web_root = Path(path) / "web"
            catalog = import_catalog(web_root)
            self.assertEqual(catalog, validate(web_root / "data", "fixture"))
            with self.assertRaisesRegex(ValueError, "Expected a study catalog"):
                validate(web_root / "data", "study")

    def test_invalid_reimport_leaves_preceding_catalog_intact(self):
        with TemporaryDirectory() as path:
            root = Path(path)
            web_root = root / "web"
            catalog = import_catalog(web_root)
            invalid = root / "invalid.html"
            invalid.write_text('<script>const DATA = [{"id":"G1-07","images":["https://example.invalid/"]}];</script>')
            with self.assertRaisesRegex(ValueError, "not an embedded JPEG or PNG"):
                import_catalog(web_root, html=invalid)
            self.assertEqual(catalog, validate(web_root / "data", "fixture"))


if __name__ == "__main__":
    unittest.main()
