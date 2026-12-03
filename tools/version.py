"""Validate the canonical app version and the published version sequence."""

import argparse
from dataclasses import dataclass
import json
from pathlib import Path
import re
import subprocess


ROOT = Path(__file__).resolve().parents[1]
STABLE_VERSION = re.compile(r"(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)")


@dataclass(frozen=True)
class AppVersion:
    name: str
    code: int

    @property
    def numbers(self):
        return tuple(int(part) for part in self.name.split("."))


def parse_version(raw):
    value = json.loads(raw)
    if not isinstance(value, dict) or value.keys() != {"version", "versionCode"}:
        raise ValueError("version.json must contain version and versionCode")
    name, code = value["version"], value["versionCode"]
    if not isinstance(name, str) or not STABLE_VERSION.fullmatch(name):
        raise ValueError("version must be a stable semantic version")
    if type(code) is not int or not 1 <= code <= 2_147_483_647:
        raise ValueError("versionCode must be a positive Android integer")
    return AppVersion(name, code)


def git(*args, root=ROOT):
    return subprocess.check_output(["git", *args], cwd=root, text=True).strip()


def check_version(root=ROOT, *, expected=None, against_tags=False):
    current = parse_version((root / "version.json").read_text(encoding="utf-8"))
    if expected is not None and expected != current.name:
        raise ValueError(f"Requested version {expected!r} differs from {current.name}")
    if not against_tags:
        return current

    published = []
    for tag in git("tag", "--list", "v*", root=root).splitlines():
        if not STABLE_VERSION.fullmatch(tag[1:]):
            continue
        tagged = parse_version(git("show", f"refs/tags/{tag}:version.json", root=root))
        if tagged.name != tag[1:]:
            raise ValueError(f"Tag {tag} does not match its version.json")
        published.append(tagged)

    ordered = sorted(published, key=lambda version: version.numbers)
    for earlier, later in zip(ordered, ordered[1:]):
        if earlier.code >= later.code:
            raise ValueError("Published Android versionCode values must increase")
    if ordered:
        latest = ordered[-1]
        if current.numbers < latest.numbers:
            raise ValueError(f"App version is older than v{latest.name}")
        if current.name == latest.name and current.code != latest.code:
            raise ValueError("Published versions retain their original versionCode")
        if current.numbers > latest.numbers and current.code <= latest.code:
            raise ValueError(f"A new version must have versionCode greater than {latest.code}")
    return current


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    subcommands = parser.add_subparsers(dest="command", required=True)
    check = subcommands.add_parser("check")
    check.add_argument("--expect")
    check.add_argument("--against-git-tags", action="store_true")
    args = parser.parse_args()
    try:
        version = check_version(expected=args.expect, against_tags=args.against_git_tags)
    except (OSError, ValueError, subprocess.CalledProcessError) as exc:
        parser.exit(1, f"Version check failed: {exc}\n")
    print(f"Version {version.name} (Android versionCode {version.code})")


if __name__ == "__main__":
    main()
