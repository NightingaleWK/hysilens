# Offline study app

## 1. Scope

The same static UI runs in a browser and Android WebView. Keep learning and review behavior in the web state engine so both entry points exercise the same code.

## 2. Interfaces

- `HysilensEngine.decodeBank(raw)` validates the runtime catalog shape and indexes items by permanent ID.
- `HysilensCatalog.importFile(file)` resolves to a checked catalog. `HysilensCatalog.load()` returns the active catalog or `null`, and `HysilensCatalog.replace(bank)` resolves after its write transaction completes.
- `HysilensEngine.reduce(state, action)` applies local study changes. The page saves the returned snapshot once.
- `window.hysilensBack()` returns a Boolean. The Android activity calls it for system back and finishes its task at the catalog root.

## 3. Contracts

- The input is a local UTF-8 `.html` or `.htm` file of at most 32 MiB. Read its static `const DATA = [...];` array as text. Syntax, record fields, unique IDs, links, and embedded JPEG or PNG images must pass validation before saving. All imported content is rendered as escaped text or validated image data.
- The catalog record has `schemaVersion: 1`, `fileName` and `items`. Store it at the key `active` in the `catalogs` object store in IndexedDB database `hysilens.catalog`, schema version `1`. Build the `byId` index at load time.
- At startup, prefer a valid stored catalog. After a successful lookup returns no saved catalog, fetch `./study-bank.txt` as text from the app origin and pass it to `HysilensCatalog.parseHTML`. If that yields no valid catalog, show the import entry. A packaged catalog is read from the APK and only manual imports are written to IndexedDB.
- Android packages `./app-version.json` with `version` and `versionCode`. Browser development can serve the page without that generated asset.
- The Web Storage key is `hysilens.study.v1`. A snapshot saves marks, filters, queue, current reveal state and graded results together. The Android asset origin stays fixed across upgrades. A valid replacement opens the core scope and reconciles previous state by ID.
- Marks are exclusive by ID. Answering correctly places the ID in mastered and clears the wrong mark. Answering incorrectly leaves it in wrong review. A quiz samples at most five unique IDs from its starting range.

## 4. Validation and errors

| Condition | Behavior |
| --- | --- |
| No valid stored or packaged catalog | Offer `导入 HTML` and open the native file chooser when selected. |
| No stored catalog and a valid packaged catalog | Open the core catalog using the packaged data and restore any valid saved progress. |
| Cancelled chooser | Keep the current screen, catalog and progress. |
| Malformed input, unsupported image, or failed write | Show the import failure and retain the current catalog. |
| Failed IndexedDB read | Show actions to retry the read or import a local file. Keep the existing progress snapshot available for recovery. |
| Empty scope | Show a usable empty state. |
| Unrevealed or already advanced question | Ignore stale grading events. |
| Saved snapshot contains IDs absent from the catalog | Preserve valid marks and filters. Restore a run only when its queue is valid. |
| Local storage is unavailable or a write fails | Retain the current session and expose a save or recovery action. |

## 5. Examples

- The complete local study HTML opens the 60 core items on first import. Selecting all levels shows 226 items.
- Three eligible items produce a three-question quiz with its actual denominator.
- Answer labels and study hints become accessible after reveal. Before reveal, an image describes its position as a question image.

## 6. Tests

Run `npm run check`, `npm test`, and `npm run test:browser`. Exercise initial import, cancellation, validation, failed replacement, successful replacement, reopening from local storage, and the zero, short and full quiz flows. Use the full local study HTML to confirm the item counts and image display with requests confined to the app origin. Android picker integration and force-stop provide separate test evidence.

Exercise a fresh launch with packaged data and a relaunch after manually choosing different data. Verify that the saved catalog wins on relaunch, the retry screen preserves progress during a transient read failure, and the default build offers the importer.

## 7. Import and navigation examples

Resolve `await HysilensCatalog.importFile(file)` and then `await HysilensCatalog.replace(bank)` before showing the new catalog. A cancelled or invalid selection leaves the previous IndexedDB record available on restart.

Use `HysilensCatalog.parseHTML` on the packaged text and activate the resulting catalog through the usual startup path. Reserve `replace` for a valid file explicitly selected by the user.

A detail or overlay returns `true` after scheduling a history back operation. A catalog root returns `false` immediately. Forward that Boolean to the native callback so each back input has one owner.
