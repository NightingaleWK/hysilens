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
    def test_apk_allows_generated_profiles_and_rejects_unreviewed_assets(self):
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
            dataset = b'{"kind":"study"}'
            (web / "data" / "signs.json").write_bytes(dataset)
            apk = root / "app-release.apk"
            with ZipFile(apk, "w") as bundle:
                bundle.writestr("assets/app-version.json", '{"version":"0.1.0","versionCode":1}')
                bundle.writestr("assets/data/signs.json", dataset)
                bundle.writestr("assets/dexopt/baseline.prof", b"pro\x00010\x00")
                bundle.writestr("assets/dexopt/baseline.profm", b"prm\x00002\x00")
            with patch("release_manifest.subprocess.check_output", side_effect=[cert, badging]):
                actual = release_manifest.verify_apk(apk, version, signer, root, web=web)
                self.assertEqual(actual, hashlib.sha256(dataset).hexdigest())

            with ZipFile(apk, "a") as bundle:
                bundle.writestr("assets/dexopt/not-reviewed.prof", "extra")
            with (
                patch("release_manifest.subprocess.check_output", side_effect=[cert, badging]),
                self.assertRaisesRegex(ValueError, "APK asset inventory"),
            ):
                release_manifest.verify_apk(apk, version, signer, root, web=web)

    def test_bundle_rejects_changed_apk_or_provenance(self):
        version = AppVersion("0.1.0", 1)
        commit, signer, run_id = "a" * 64, "b" * 64, "123"
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            bundle = root / "dist"
            bundle.mkdir()
            web = root / "web"
            (web / "data").mkdir(parents=True)
            dataset = b'{"kind":"study"}'
            (web / "data" / "signs.json").write_bytes(dataset)
            apk = bundle / "hysilens-v0.1.0.apk"
            apk.write_bytes(b"checked APK")
            provenance = {
                "applicationId": release_manifest.PACKAGE_ID,
                "version": "0.1.0",
                "versionCode": 1,
                "commit": commit,
                "workflowRunId": run_id,
                "apkSha256": hashlib.sha256(apk.read_bytes()).hexdigest(),
                "contentSha256": hashlib.sha256(dataset).hexdigest(),
                "signerSha256": signer,
            }
            (bundle / "provenance.json").write_text(json.dumps(provenance))
            (bundle / "SHA256SUMS").write_text(release_manifest.checksum_text(bundle, version))
            release_manifest.verify(bundle, version, commit, signer, run_id, web=web)
            with self.assertRaisesRegex(ValueError, "provenance"):
                release_manifest.verify(bundle, version, commit, "c" * 64, run_id, web=web)
            apk.write_bytes(b"altered APK")
            with self.assertRaisesRegex(ValueError, "provenance"):
                release_manifest.verify(bundle, version, commit, signer, run_id, web=web)


if __name__ == "__main__":
    unittest.main()
