"""Verify a signed release APK and the exact files uploaded to GitHub."""

import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import zipfile

from version import ROOT, check_version, parse_version


PACKAGE_ID = "io.github.nightingalewk.hysilens"
SIGNATURE = re.compile(r"[0-9a-f]{64}")
PROVENANCE = "provenance.json"
CHECKSUMS = "SHA256SUMS"
BASELINE_PROFILE_ASSETS = {"assets/dexopt/baseline.prof", "assets/dexopt/baseline.profm"}
RUNTIME_WEB_ASSETS = ("app.js", "catalog.js", "engine.js", "index.html", "style.css")


def digest(path):
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def signer_sha256(value):
    normalized = value.replace(":", "").strip().lower()
    if not SIGNATURE.fullmatch(normalized):
        raise ValueError("Expected a SHA-256 signing certificate fingerprint")
    return normalized


def runtime_assets(web):
    assets = {f"assets/{name}": web / name for name in RUNTIME_WEB_ASSETS}
    for name, path in assets.items():
        if path.is_symlink() or not path.is_file():
            raise ValueError(f"Missing regular Web source file for {name}")
    return assets


def web_assets_digest(assets):
    inventory = [(name, digest(path)) for name, path in sorted(assets.items())]
    canonical = json.dumps(inventory, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(canonical).hexdigest()


def verify_apk(apk, version, signer, tools, *, web=ROOT / "web"):
    signing = subprocess.check_output(
        [str(tools / "apksigner"), "verify", "--verbose", "--print-certs", str(apk)],
        text=True,
    )
    fingerprints = re.findall(r"^Signer #\d+ certificate SHA-256 digest: (\S+)$", signing, re.M)
    if [signer_sha256(fingerprint) for fingerprint in fingerprints] != [signer]:
        raise ValueError("APK must have exactly the approved signing certificate")

    badging = subprocess.check_output([str(tools / "aapt"), "dump", "badging", str(apk)], text=True)
    manifest = re.search(
        r"^package: name='([^']+)' versionCode='([^']+)' versionName='([^']+)'", badging, re.M,
    )
    if not manifest or manifest.groups() != (PACKAGE_ID, str(version.code), version.name):
        raise ValueError("APK package name, versionCode, or versionName differs from source")
    if not re.search(r"^sdkVersion:'26'$", badging, re.M):
        raise ValueError("APK minSdk differs from the planned Android 8.0 target")
    forbidden = re.search(
        r"^uses-permission\S*: name='(android\.permission\."
        r"(?:INTERNET|(?:READ|WRITE|MANAGE)_EXTERNAL_STORAGE|READ_MEDIA_[A-Z_]+))'",
        badging, re.M,
    )
    if forbidden:
        raise ValueError(f"Offline APK unexpectedly requests {forbidden[1]}")

    reviewed = runtime_assets(web)
    license_file = web.parent / "LICENSE"
    if license_file.is_symlink() or not license_file.is_file():
        raise ValueError("Missing regular project LICENSE file")
    sources = reviewed | {"assets/LICENSE": license_file}
    with zipfile.ZipFile(apk) as package:
        names = Counter(package.namelist())
        if names["assets/app-version.json"] != 1 or parse_version(
            package.read("assets/app-version.json")
        ) != version:
            raise ValueError("Displayed version in APK assets differs from source")

        if any(name == "assets/data" or name.startswith("assets/data/") for name in names):
            raise ValueError("APK must exclude the local study assets directory")
        bundled = {name for name in names if name.startswith("assets/") and not name.endswith("/")}
        generated = BASELINE_PROFILE_ASSETS & bundled
        if bundled != (sources.keys() | {"assets/app-version.json"} | generated) or any(
            names[asset] != 1 for asset in generated
        ):
            raise ValueError("APK asset inventory differs from the reviewed source")
        for asset, path in sources.items():
            if names[asset] != 1 or package.read(asset) != path.read_bytes():
                raise ValueError(f"APK asset {asset} differs from the reviewed source")

    return web_assets_digest(reviewed)


def asset_name(version):
    return f"hysilens-v{version.name}.apk"


def checksum_text(directory, version):
    return "".join(
        f"{digest(directory / name)}  {name}\n" for name in (asset_name(version), PROVENANCE)
    )


def create(directory, apk, version, commit, signer, run_id, tools):
    web_digest = verify_apk(apk, version, signer, tools)
    directory.mkdir(parents=True, exist_ok=True)
    apk_dest = directory / asset_name(version)
    shutil.copyfile(apk, apk_dest)
    provenance = {
        "applicationId": PACKAGE_ID,
        "version": version.name,
        "versionCode": version.code,
        "commit": commit,
        "workflowRunId": run_id,
        "apkSha256": digest(apk_dest),
        "webAssetsSha256": web_digest,
        "signerSha256": signer,
    }
    (directory / PROVENANCE).write_text(
        json.dumps(provenance, indent=2) + "\n", encoding="utf-8",
    )
    (directory / CHECKSUMS).write_text(checksum_text(directory, version), encoding="utf-8")


def verify(directory, version, commit, signer, run_id, *, web=ROOT / "web"):
    apk_name = asset_name(version)
    if {path.name for path in directory.iterdir()} != {apk_name, PROVENANCE, CHECKSUMS}:
        raise ValueError("Bundle must contain exactly the checked APK, provenance and checksums")
    provenance = json.loads((directory / PROVENANCE).read_text(encoding="utf-8"))
    required = {
        "applicationId": PACKAGE_ID,
        "version": version.name,
        "versionCode": version.code,
        "commit": commit,
        "workflowRunId": run_id,
        "apkSha256": digest(directory / apk_name),
        "webAssetsSha256": web_assets_digest(runtime_assets(web)),
        "signerSha256": signer,
    }
    if provenance != required:
        raise ValueError("Bundle provenance differs from the approved source, signer or APK")
    if (directory / CHECKSUMS).read_text(encoding="utf-8") != checksum_text(directory, version):
        raise ValueError("Bundle checksums do not match the actual files")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    subcommands = parser.add_subparsers(dest="command", required=True)
    for command in ("create", "verify"):
        subparser = subcommands.add_parser(command)
        subparser.add_argument("--dist", type=Path, required=True)
        subparser.add_argument("--version", required=True)
        subparser.add_argument("--commit", required=True)
        subparser.add_argument("--signer", required=True)
        subparser.add_argument("--run-id", required=True)
        if command == "create":
            subparser.add_argument("--apk", type=Path, required=True)
            subparser.add_argument("--build-tools", type=Path, required=True)
    args = parser.parse_args()
    try:
        version = check_version(expected=args.version)
        signer = signer_sha256(args.signer)
        if not SIGNATURE.fullmatch(args.commit) or not re.fullmatch(r"[0-9]+", args.run_id):
            raise ValueError("Expected a SHA-256 Git commit and numeric Actions run ID")
        if args.command == "create":
            create(args.dist, args.apk, version, args.commit, signer, args.run_id, args.build_tools)
        verify(args.dist, version, args.commit, signer, args.run_id)
    except (OSError, ValueError, subprocess.CalledProcessError, zipfile.BadZipFile) as exc:
        parser.exit(1, f"Release assets check failed: {exc}\n")
    print(f"Release assets verified for v{version.name} at {args.commit}")


if __name__ == "__main__":
    main()
