import hashlib
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile


sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tools"))

import release_guard
import release_manifest
from import_content import study_items
from make_import_fixture import write_html
from version import AppVersion, check_version, parse_version


class VersionTests(unittest.TestCase):
    def test_version_code_must_be_an_integer(self):
        for code in (True, 0, 1.0):
            with self.subTest(code=code), self.assertRaises(ValueError):
                parse_version(json.dumps({"version": "0.1.0", "versionCode": code}))

    def test_malformed_semver_is_rejected(self):
        for candidate in ("0.01.0", "0.1.0-rc.1", "v0.1.0"):
            with self.subTest(candidate=candidate), self.assertRaises(ValueError):
                parse_version(json.dumps({"version": candidate, "versionCode": 1}))

    def test_new_release_requires_higher_version_code(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "version.json").write_text('{"version":"0.1.1","versionCode":1}')
            with patch("version.git", side_effect=["v0.1.0", '{"version":"0.1.0","versionCode":1}']):
                with self.assertRaisesRegex(ValueError, "greater than 1"):
                    check_version(root, against_tags=True)


class SourceGuardTests(unittest.TestCase):
    def setUp(self):
        self.commit = "a" * 64
        self.environment = {
            "GITHUB_REPOSITORY": release_guard.REPOSITORY,
            "GITHUB_EVENT_NAME": "workflow_dispatch",
            "GITHUB_REF": release_guard.MAIN_REF,
            "GITHUB_SHA": self.commit,
        }

    def test_sha1_cannot_pass_exact_checkout(self):
        with self.assertRaisesRegex(ValueError, "64-character"):
            release_guard.verify_checkout("a" * 40, release_guard.MAIN_REF)

    def test_changed_main_stops_release(self):
        with patch.object(release_guard, "verify_checkout", return_value="b" * 64):
            with self.assertRaisesRegex(ValueError, "Remote main"):
                release_guard.verify_release("0.1.0", self.commit, environment=self.environment)

    def test_existing_remote_tag_stops_release(self):
        with (
            patch.object(release_guard, "verify_checkout", return_value=self.commit),
            patch.object(release_guard, "check_version", return_value=AppVersion("0.1.0", 1)),
            patch.object(release_guard, "remote_refs", return_value={"refs/tags/v0.1.0": self.commit}),
        ):
            with self.assertRaisesRegex(ValueError, "already exists"):
                release_guard.verify_release("0.1.0", self.commit, environment=self.environment)


class ReleaseManifestTests(unittest.TestCase):
    def write_runtime_web_files(self, web):
        files = {
            "app.js": b"app();",
            "catalog.js": b"catalog();",
            "engine.js": b"engine();",
            "index.html": b"<html>Catalog import</html>",
            "style.css": b"body {}",
        }
        for name, body in files.items():
            (web / name).write_bytes(body)
        return files

    def test_apk_checks_runtime_web_bytes_and_license_and_excludes_local_study_assets(self):
        version = AppVersion("0.1.0", 1)
        signer = "a" * 64
        badging = (
            f"package: name='{release_manifest.PACKAGE_ID}' versionCode='1' versionName='0.1.0'\n"
            "sdkVersion:'26'\n"
        )
        cert = f"Signer #1 certificate SHA-256 digest: {signer}\n"
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            web = root / "web"
            (web / "data").mkdir(parents=True)
            dataset = b'{"private":"local study data"}'
            (web / "data" / "signs.json").write_bytes(dataset)
            (web / "study-original.html").write_bytes(b"Local HTML input")
            files = self.write_runtime_web_files(web)
            license_file = root / "LICENSE"
            notice = b"Project license notice\n"
            license_file.write_bytes(notice)
            apk = root / "app-release.apk"
            with ZipFile(apk, "w") as bundle:
                bundle.writestr("assets/app-version.json", '{"version":"0.1.0","versionCode":1}')
                bundle.writestr("assets/LICENSE", notice)
                for name, body in files.items():
                    bundle.writestr(f"assets/{name}", body)
                bundle.writestr("assets/dexopt/baseline.prof", b"pro\x00010\x00")
                bundle.writestr("assets/dexopt/baseline.profm", b"prm\x00002\x00")
            with patch("release_manifest.subprocess.check_output", side_effect=[cert, badging]):
                actual = release_manifest.verify_apk(apk, version, signer, root, web=web)
            pairs = [(f"assets/{name}", hashlib.sha256(body).hexdigest()) for name, body in sorted(files.items())]
            inventory = json.dumps(pairs, separators=(",", ":")).encode()
            self.assertEqual(actual, hashlib.sha256(inventory).hexdigest())

            for permission in ("INTERNET", "READ_EXTERNAL_STORAGE", "MANAGE_EXTERNAL_STORAGE", "READ_MEDIA_IMAGES"):
                permission_badging = badging + f"uses-permission: name='android.permission.{permission}'\n"
                with (
                    self.subTest(permission=permission),
                    patch("release_manifest.subprocess.check_output", side_effect=[cert, permission_badging]),
                    self.assertRaisesRegex(ValueError, permission),
                ):
                    release_manifest.verify_apk(apk, version, signer, root, web=web)

            (web / "index.html").write_text("changed Web file", encoding="utf-8")
            with (
                patch("release_manifest.subprocess.check_output", side_effect=[cert, badging]),
                self.assertRaisesRegex(ValueError, "assets/index.html differs"),
            ):
                release_manifest.verify_apk(apk, version, signer, root, web=web)
            (web / "index.html").write_bytes(files["index.html"])

            license_file.write_bytes(b"changed project license")
            with (
                patch("release_manifest.subprocess.check_output", side_effect=[cert, badging]),
                self.assertRaisesRegex(ValueError, "assets/LICENSE differs"),
            ):
                release_manifest.verify_apk(apk, version, signer, root, web=web)
            license_file.write_bytes(notice)

            with ZipFile(apk, "a") as bundle:
                bundle.writestr("assets/study-original.html", "extra")
            with (
                patch("release_manifest.subprocess.check_output", side_effect=[cert, badging]),
                self.assertRaisesRegex(ValueError, "APK asset inventory"),
            ):
                release_manifest.verify_apk(apk, version, signer, root, web=web)

            with ZipFile(apk, "a") as bundle:
                bundle.writestr("assets/data/signs.json", dataset)
            with (
                patch("release_manifest.subprocess.check_output", side_effect=[cert, badging]),
                self.assertRaisesRegex(ValueError, "must exclude the local study assets"),
            ):
                release_manifest.verify_apk(apk, version, signer, root, web=web)

    def test_bundle_rejects_changed_apk_web_assets_or_provenance(self):
        version = AppVersion("0.1.0", 1)
        commit, signer, run_id = "a" * 64, "b" * 64, "123"
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            bundle = root / "dist"
            bundle.mkdir()
            web = root / "web"
            (web / "data").mkdir(parents=True)
            files = self.write_runtime_web_files(web)
            dataset = web / "data" / "signs.json"
            dataset.write_text("Local catalog", encoding="utf-8")
            apk = bundle / "hysilens-v0.1.0.apk"
            apk.write_bytes(b"checked APK")
            provenance = {
                "applicationId": release_manifest.PACKAGE_ID,
                "version": "0.1.0",
                "versionCode": 1,
                "commit": commit,
                "workflowRunId": run_id,
                "apkSha256": hashlib.sha256(apk.read_bytes()).hexdigest(),
                "webAssetsSha256": release_manifest.web_assets_digest(release_manifest.runtime_assets(web)),
                "signerSha256": signer,
            }
            (bundle / "provenance.json").write_text(json.dumps(provenance))
            (bundle / "SHA256SUMS").write_text(release_manifest.checksum_text(bundle, version))
            release_manifest.verify(bundle, version, commit, signer, run_id, web=web)
            dataset.write_text("Other local catalog", encoding="utf-8")
            release_manifest.verify(bundle, version, commit, signer, run_id, web=web)
            with self.assertRaisesRegex(ValueError, "provenance"):
                release_manifest.verify(bundle, version, commit, "c" * 64, run_id, web=web)
            (web / "index.html").write_text("Altered Web app", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "provenance"):
                release_manifest.verify(bundle, version, commit, signer, run_id, web=web)
            (web / "index.html").write_bytes(files["index.html"])
            apk.write_bytes(b"altered APK")
            with self.assertRaisesRegex(ValueError, "provenance"):
                release_manifest.verify(bundle, version, commit, signer, run_id, web=web)


class ImportFixtureTests(unittest.TestCase):
    def test_fixture_matches_the_offline_html_format(self):
        with tempfile.TemporaryDirectory() as directory:
            fixture = Path(directory) / "fixture.html"
            write_html(fixture)
            items = study_items(fixture.read_bytes(), is_html=True)
        self.assertEqual(len(items), 9)
        self.assertEqual(sum(item["priority"] == "核心" for item in items), 6)
        self.assertTrue(all(item["source"] == "界面测试资料" for item in items))
        images = [image for item in items for image in item["images"]]
        self.assertEqual(len(images), 10)
        self.assertTrue(all(image.startswith("data:image/png;base64,") for image in images))


if __name__ == "__main__":
    unittest.main()
