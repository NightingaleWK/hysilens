"""Check the Git object and release state before signing or publication."""

import argparse
import os
import re
import subprocess

from version import ROOT, check_version, git


REPOSITORY = "NightingaleWK/hysilens"
MAIN_REF = "refs/heads/main"
SHA256 = re.compile(r"[0-9a-f]{64}")


def remote_refs(*names, root=ROOT):
    output = git("ls-remote", "--refs", "origin", *names, root=root)
    refs = {}
    for line in output.splitlines():
        sha, name = line.split("\t", 1)
        if not SHA256.fullmatch(sha):
            raise ValueError(f"Remote ref {name} did not return a full SHA-256 object ID")
        refs[name] = sha
    return refs


def verify_checkout(expected_sha, event_ref, *, root=ROOT):
    if not SHA256.fullmatch(expected_sha):
        raise ValueError("Expected a 64-character lowercase SHA-256 Git object ID")
    if git("rev-parse", "--show-object-format", root=root) != "sha256":
        raise ValueError("Checkout is not a SHA-256 repository")
    if git("rev-parse", "HEAD", root=root) != expected_sha:
        raise ValueError("Checkout does not match the expected Git object ID")
    # The remote ref can advance while an ordinary CI job is queued. Report
    # its current value while validating the immutable event object's checkout.
    return remote_refs(event_ref, root=root).get(event_ref)


def verify_release(version, expected_sha, *, root=ROOT, environment=None):
    env = os.environ if environment is None else environment
    if env.get("GITHUB_REPOSITORY") != REPOSITORY:
        raise ValueError(f"Release must run in {REPOSITORY}")
    if env.get("GITHUB_EVENT_NAME") != "workflow_dispatch" or env.get("GITHUB_REF") != MAIN_REF:
        raise ValueError("Release must be manually dispatched from main")
    if env.get("GITHUB_SHA") != expected_sha:
        raise ValueError("Dispatch commit does not match the approved object ID")

    remote_main = verify_checkout(expected_sha, MAIN_REF, root=root)
    if remote_main != expected_sha:
        raise ValueError("Remote main no longer points at the approved object ID")
    source = check_version(root, expected=version, against_tags=True)
    tag = f"v{source.name}"
    tag_ref = f"refs/tags/{tag}"
    if tag_ref in remote_refs(tag_ref, root=root):
        raise ValueError(f"Tag {tag} already exists")

    if not (root / "docs" / "releases" / f"{tag}.md").is_file():
        raise ValueError(f"Release notes for {tag} are missing")

    # Listing with pagination distinguishes an absent release from a failed
    # request. The publish job repeats this check with draft visibility.
    releases = subprocess.check_output(
        ["gh", "api", "--paginate", f"repos/{REPOSITORY}/releases?per_page=100",
         "--jq", ".[].tag_name"],
        cwd=root,
        env=env,
        text=True,
    ).splitlines()
    if tag in releases:
        raise ValueError(f"Release {tag} already exists")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    subcommands = parser.add_subparsers(dest="command", required=True)
    subcommands.add_parser("ci")
    release = subcommands.add_parser("release")
    release.add_argument("--version", required=True)
    release.add_argument("--expected-sha", required=True)
    args = parser.parse_args()
    try:
        if args.command == "ci":
            sha, ref = os.environ["GITHUB_SHA"], os.environ["GITHUB_REF"]
            remote_sha = verify_checkout(sha, ref)
            print(f"Git checkout (SHA-256): {sha}")
            print(f"Remote {ref}: {remote_sha or 'ref no longer advertised'}")
        else:
            verify_release(args.version, args.expected_sha)
            print(f"Release v{args.version} approved source: {args.expected_sha}")
    except (KeyError, OSError, ValueError, subprocess.CalledProcessError) as exc:
        parser.exit(1, f"Source check failed: {exc}\n")


if __name__ == "__main__":
    main()
