# Android build and release

## 1. Scope

This contract covers input assets, Android package identity, verification in CI, and publication of a signed APK.

## 2. Commands

```bash
python3 tools/import_content.py --html study.html --pdf reference.pdf
python3 tools/check_content.py
python3 tools/version.py check --against-git-tags
./android/gradlew -p android :app:lintDebug :app:assembleDebug
```

Use `--fixture` on both content commands when building test materials. The importer also accepts `--reconstructed-json` from a separately verified regeneration.

## 3. Contracts

- Version data is rooted in `version.json`. Gradle sets Manifest versions and generates `assets/app-version.json` from it. A debug-only `-PdebugVersionCode` can exercise an update on an isolated emulator.
- The package is `io.github.nightingalewk.hysilens`, with a `.debug` suffix for trial builds. The web assets load from `https://appassets.androidplatform.net/assets/`. The APK needs no INTERNET permission.
- Catalog generation stages and verifies the entire `web/data/` directory before promotion. The checker verifies IDs, image paths, formats, references and corpus counts.
- The signing environment uses `HYSILENS_KEYSTORE`, `HYSILENS_STORE_PASSWORD`, `HYSILENS_KEY_ALIAS`, and `HYSILENS_KEY_PASSWORD`. CI passes signing material only to the approved build job.
- The manual workflow accepts `version` and `expected_sha`. GitHub advertises a SHA-256 repository, so the full checkout ID has 64 lowercase hexadecimal characters.
- Release identity covers the approved source, version, Android package and signer. The draft and anonymous downloads are checked against the built APK bytes, SHA-256 and provenance.
- Release APK inventory checks compare all bundled web files and the generated version asset. Android build tools may add one `assets/dexopt/baseline.prof` and one `assets/dexopt/baseline.profm`. Unexpected paths and duplicate entries fail verification.

## 4. Validation and errors

| Condition | Behavior |
| --- | --- |
| Source HTML has no unambiguous static DATA array | Report an import error and retain the preceding generated bundle. |
| Fixture data reaches the study validator | Reject the artifact as a publication input. |
| Any signing variable is set without the complete set | Fail Gradle configuration. |
| Android reports no available WebView provider during startup | Display a provider recovery message. Smoke test failures report `dumpsys webviewupdate` and relevant logcat tags. |
| Dispatch SHA, checkout, and approved remote main disagree | Block the formal release. |
| Tag or Release already exists | Use the versioned recovery instructions and the original verified bytes. |

## 5. Cases

- A fixture debug build tests parsing, UI and Android startup using artificial signs.
- A first candidate includes the complete study corpus and matching package metadata.
- A signed update retains the package, signing identity, and storage origin with a higher version code.

## 6. Tests

Validate the content catalog, run content and release Python unit checks, and run the web tests. Inspect the actual APK for the version asset, network permissions, identity and certificate. Emulator tests cover offline practice, process exit and an updated debug package. Use an Android 8 test image with an active WebView provider. Recheck the real Release download and record the target phone experience.

## 7. Version example

`version.json` is edited before creating the approved commit. Both the displayed version and the manifest version are generated from this commit. The Release workflow verifies the full commit ID and reads the published asset back before completion.
