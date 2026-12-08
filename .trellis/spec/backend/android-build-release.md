# Android build and release

## 1. Scope

This contract covers input assets, Android package identity, verification in CI, and publication of a signed APK.

## 2. Commands

```bash
python3 tools/import_content.py --html study.html --pdf reference.pdf
python3 tools/check_content.py
python3 tools/make_import_fixture.py /tmp/hysilens-smoke.html
python3 tools/version.py check --against-git-tags
./android/gradlew -p android :app:lintDebug :app:assembleDebug
./android/gradlew -p android -PstudyHtml=/absolute/local/study.html :app:assembleRelease
```

Use `--fixture` on both content commands when building test materials. The importer also accepts `--reconstructed-json` from a separately verified regeneration.

## 3. Contracts

- `version.json` owns the formal `version` and `versionCode`. The manifest and `assets/app-version.json` use the base version. A debug-only `-PdebugVersionCode` sets the debug manifest code and the packaged asset code for local previews or isolated upgrade tests.
- The package is `io.github.nightingalewk.hysilens`, with a `.debug` suffix for trial builds. The web assets load from `https://appassets.androidplatform.net/assets/`. The APK needs neither INTERNET nor broad storage permissions.
- The first-run HTML input starts a single `ACTION_OPEN_DOCUMENT` picker from the packaged origin via `WebChromeClient.onShowFileChooser`. Pass the selected `content:` URI to the chooser callback with the temporary read grant. The app keeps normal file and content URL access disabled in WebView.
- A main-frame GET with a user gesture from the active packaged page opens an `ACTION_VIEW` intent with `CATEGORY_BROWSABLE` for `https://nightingalewk.cn/` or `https://github.com/NightingaleWK/hysilens`. WebView resource requests continue to use the packaged origin.
- The Activity sends `hysilens-appearance` with an origin-restricted `WebMessagePort` after the packaged page loads. Android sends `light` or `dark` according to `Configuration.uiMode`. The page replies with its resolved appearance using the same values. Update the background and system bar contrast with the reply from the current port. Close the port when replacing or disposing the page.
- Catalog generation stages and verifies the entire `web/data/` directory for local source comparison. Default builds include `app.js`, `catalog.js`, `engine.js`, `index.html`, `style.css`, the generated version asset, and the root `LICENSE` as `assets/LICENSE`. CI requires `web/data/` to be untracked and passes a separate synthetic HTML document to the emulator test.
- An explicit `-PstudyHtml=<path>` makes the local UTF-8 HTML an input to `PrepareWebAssets`. The task copies those bytes to `assets/study-bank.txt`. The synchronized output directory drops that file when a later build omits the property. Keep authorized source material and the resulting APK on personal devices, for example under the ignored `.reference/` and `dist/` directories. Public builds use the default asset inventory.
- The signing environment uses `HYSILENS_KEYSTORE`, `HYSILENS_STORE_PASSWORD`, `HYSILENS_KEY_ALIAS`, and `HYSILENS_KEY_PASSWORD`. CI passes signing material only to the approved build job.
- The manual workflow accepts `version` and `expected_sha`. GitHub advertises a SHA-256 repository, so the full checkout ID has 64 lowercase hexadecimal characters.
- Release identity covers the approved source, version, Android package and signer. `provenance.json` includes `webAssetsSha256` from the sorted asset-path and file-digest pairs. The draft and anonymous downloads are checked against the built APK bytes, SHA-256 and provenance.
- Release APK inventory checks compare the five web files, the generated version asset and the byte-for-byte copy of `LICENSE`. Android build tools may add one `assets/dexopt/baseline.prof` and one `assets/dexopt/baseline.profm`. Unexpected paths and duplicate entries fail verification.

## 4. Validation and errors

| Condition | Behavior |
| --- | --- |
| Source HTML has no unambiguous static DATA array | Report an import error and retain the preceding generated bundle. |
| `web/data/` appears in Git or the APK contains a web asset outside the fixed inventory | CI or APK verification fails before publication. |
| The local `studyHtml` property names a missing file | Gradle rejects the specified input. |
| User cancels the picker or the selection is invalid | Resolve the file callback with an empty result for cancellation or an invalid URI. The web importer reports file validation errors for selected documents. |
| No handler for the browser intent | Keep the settings page available and show a short error toast. |
| APK license notice is missing, duplicated, or differs from the root `LICENSE` | Fail APK verification before publication. |
| Any signing variable is set without the complete set | Fail Gradle configuration. |
| Android reports no available WebView provider during startup | Display a provider recovery message. Smoke test failures report `dumpsys webviewupdate` and relevant logcat tags. |
| Dispatch SHA, checkout, and approved remote main disagree | Block the formal release. |
| Tag or Release already exists | Use the versioned recovery instructions and the original verified bytes. |

## 5. Cases

- A fresh debug build asks to import a file. The emulator selects the synthetic HTML from Downloads, then practices offline.
- A fresh local APK built with `-PstudyHtml` opens its catalog in airplane mode. The optional asset is a text input for the app's existing static parser.
- Manual appearance works on Android 8.0 WebView. On Android 11, changing system night mode while the app is open also updates the page and system bars when the preference is `system`.
- The first public candidate contains the import UI and matching package metadata. Study material is supplied by the person using the app after installation.
- A signed update retains the package, signing identity, and storage origin with a higher version code.

## 6. Tests

Validate the local content catalog, run content and release Python unit checks, and run the web tests. Inspect the actual APK for its asset inventory, version asset, permissions, identity and certificate. Use `tests/release/android_smoke.py --apk APK --import-html HTML` to exercise DocumentsUI, offline practice, process exit and data retention. Add `--upgrade-apk APK` with a higher debug code to test updates. Use an Android 8 test image with an active WebView provider. Recheck the public Release download and record the verification environment.

Use the preview checks below for local task delivery. When testing native startup or installation, run the smoke script with `--apk APK --package io.github.nightingalewk.hysilens.debug` on a fresh emulator. For a local signed overlay of the same version code, add `--allow-same-version-upgrade` with `--upgrade-apk APK`. Build a default APK immediately after a local bundle in the same workspace and run the regular asset inventory check on it.

Verify the native appearance colors and external link intents on the Android 8 and 11 images where available. Trigger both links through Settings and verify the external handler receives the full URI. Press system Back to recover the Settings screen. Test a v1 progress snapshot by grading an item in the original APK, installing the new APK over it, and checking the revealed question and wrong-answer list.

## 7. Version example

`version.json` is edited before creating the approved commit. Both the displayed version and the manifest version are generated from this commit. The Release workflow verifies the full commit ID and reads the published asset back before completion.

Generate the synthetic smoke test HTML in runner temporary storage and push it to the emulator's Downloads folder. Keep the APK build input limited to approved runtime assets.

Use the default release build and its verified output for GitHub Releases. The release asset is `hysilens-v<version>.apk`.

On the Android 11 test image, use keyboard focus to activate a file row in DocumentsUI. The row handles finger and stylus gestures, while the shell injects a tap with an unspecified tool type. Confirm that focus is on the named file before sending Enter. Preserve the system chooser result as the only source of the imported URI. [Android shell input](https://android.googlesource.com/platform/frameworks/base/+/android-11.0.0_r1/cmds/input/src/com/android/commands/input/Input.java#382) · [DocumentsUI input handling](https://android.googlesource.com/platform/packages/apps/DocumentsUI/+/android-11.0.0_r1/src/com/android/documentsui/dirlist/InputHandlers.java#83)

## 8. Local preview numbering and delivery

Build a local preview from the final changes of each implementation task. Verify the actual APK and link it in the completion message with its build number. Store the preview and its records under the ignored `dist/` directory. Distribution is limited to the person validating the task. Formal publication has its own approval and release workflow.

Use `dist/hysilens-v<version>-preview.<versionCode>.apk`. The base version comes from `version.json`. The preview series starts at `1000` in the `io.github.nightingalewk.hysilens.debug` package and increases for each delivery across base version changes. Allocate a code above the largest recorded preview code and any higher code already delivered for this package. Use the same local debug signing certificate across deliveries so Android can retain study data when updating the preview. Serialize allocation and builds that share the Gradle output directory. Each delivered filename identifies one APK byte sequence.

Set `hysilens_study_html` to the absolute path of the available complete local study HTML. Set `hysilens_preview_code` to the allocated build number.

```bash
./android/gradlew -p android \
  "-PstudyHtml=$hysilens_study_html" \
  "-PdebugVersionCode=$hysilens_preview_code" :app:assembleDebug
```

Copy the checked `android/app/build/outputs/apk/debug/app-debug.apk` to the preview filename. Append a record to `dist/preview-builds.jsonl` with `version`, `versionCode`, `file`, `commit`, `runtimeDirty`, `builtAt`, `apkSha256`, `signerSha256`, `webAssetsSha256` and `studySha256`. Use the checkout commit and indicate local runtime changes in `runtimeDirty`. Keep the build records when cleaning up APK files.

Verify the preview package ID, signing certificate, and matching manifest and version asset. Compare all five web assets, `assets/LICENSE` and `assets/study-bank.txt` against their build inputs. With a fresh catalog store, exercise startup from the packaged assets and confirm that the catalog opens with the expected item count. A device with a saved import continues to use it. A preview based on `0.2.0` with code `1000` produces `hysilens-v0.2.0-preview.1000.apk`. The next build uses `1001` or the next available higher code.
