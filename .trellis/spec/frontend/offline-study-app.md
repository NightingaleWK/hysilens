# Offline study app

## 1. Scope

The same static UI runs in a browser and Android WebView. Keep learning and review behavior in the web state engine so both entry points exercise the same code.

## 2. Interfaces

- `HysilensEngine.decodeBank(raw)` validates the runtime catalog shape and derives the item and relation indexes.
- `HysilensCatalog.importFile(file)` resolves to a checked catalog. `HysilensCatalog.load()` returns the active catalog or `null`, and `HysilensCatalog.replace(bank)` resolves after its write transaction completes.
- `comparisonGroups(bank, filters, marks)` returns visible groups of permanent IDs, with G entries before E entries. `comparisonVersions(bank, id)` returns the selected item and its direct counterparts. `comparisonIds(bank)` returns the full comparison question pool in catalog order.
- `practiceIds(bank, scopes)` returns an ordered union, and `reviewIds(bank, state, list)` returns the members of `mistakes` or `stars` in catalog order. Pass a pool to `createRun(kind, pool, options)` and start it through the reducer.
- `HysilensEngine.reduce(state, action)` applies local study changes. The page saves the returned snapshot once.
- `window.hysilensBack()` returns a Boolean. The Android activity calls it for system back and finishes its task at the catalog root.

## 3. Contracts

- The input is a local UTF-8 `.html` or `.htm` file of at most 32 MiB. Read its static `const DATA = [...];` array as text. Syntax, record fields, unique IDs, links, and embedded JPEG or PNG images must pass validation before saving. All imported content is rendered as escaped text or validated image data.
- The catalog record has `schemaVersion: 1`, `fileName` and `items`. Store it at the key `active` in the `catalogs` object store in IndexedDB database `hysilens.catalog`, schema version `1`. Build `byId` and `relations` at load time.
- At startup, prefer a valid stored catalog. After a successful lookup returns no saved catalog, fetch `./study-bank.txt` as text from the app origin and pass it to `HysilensCatalog.parseHTML`. If that yields no valid catalog, show the import entry. A packaged catalog is read from the APK and only manual imports are written to IndexedDB.
- Android packages `./app-version.json` with `version` and `versionCode`. Browser development can serve the page without that generated asset.
- Comparison groups use explicit G/E links, including valid one-way links, and deduplicate both directions. Search and filters apply together to an individual version. A matching version displays its group. F links belong to related study examples. Each version keeps its own learning ID and source text.
- Web Storage `hysilens.study.v2` saves the learning snapshot. When v2 is absent, read `hysilens.study.v1` and migrate the saved marks and verifiable results from the one saved run. Keep the v1 bytes for rollback. The Android asset origin is stable across upgrades. A valid replacement opens the core catalog and reconciles learning data by ID.
- `practice.scopes` accepts `all` or a union of `core`, `revised` and `legacy` (the linked comparison versions). The original catalog search and filters are independent. A quiz defaults to five and takes the selected number of distinct items up to the available pool.
- Run state contains `token`, `cursor`, `queue`, `bookAnchor` and per-ID `answers`. `answeredCount(run)` counts submitted grades. Grade events require the current run token, the active question ID and its revealed state. Runs finish when every queued ID is graded.
- `marks` tracks mastered items for the catalog count and the unlearned filter. A manual toggle writes only `marks`. A submitted correct grade sets the mark, and a wrong grade clears it. `mistakes` records wrong answers, and `stars` records favorites. `attempts[id]` has cumulative `correct` and `wrong` counts and `last`. Clearing correct members records a list-specific undo and leaves attempts available for the detail view.
- The catalog, practice, review and settings pages share the primary navigation. The catalog import screen also exposes settings. Detail, run and result pages use the compact header's back action. Detail and run actions live outside the `#main` scroller so the last part of the content remains reachable.
- Settings exposes the author and GitHub project with standard links that navigate the main frame. The Android activity handles each exact destination through the system. Returning to the app restores the current Settings page.
- The only favorite toggle belongs to the current sign detail. A revealed exercise can open the sign detail through `查看详情`. Its standalone detail omits the list book so unrevealed run items stay hidden.
- Web Storage `hysilens.theme` accepts `light`, `dark` or `system`. The header icon cycles these preferences and the Settings page selects them directly. Both controls use the same preference writer. Resolve `system` using the native WebView setting or the browser media query. Style the interface from the resolved theme and put sign images on a neutral light canvas.

## 4. Validation and errors

| Condition | Behavior |
| --- | --- |
| No valid stored or packaged catalog | Offer `导入 HTML` and open the native file chooser when selected. |
| No stored catalog and a valid packaged catalog | Open the core catalog using the packaged data and restore any valid saved progress. |
| Cancelled chooser | Keep the current screen, catalog and progress. |
| Malformed input, unsupported image, or failed write | Show the import failure and retain the current catalog. |
| Failed IndexedDB read | Show actions to retry the read or import a local file. Keep the existing progress snapshot available for recovery. |
| Empty scope | Show the count and prevent starting an empty run. |
| Unrevealed, graded or stale question | Ignore the grade and preserve the counts. |
| Saved snapshot contains IDs absent from the catalog | Preserve valid marks, counts and list membership. Restore a run only when its question queue is valid. |
| Local storage is unavailable or a write fails | Retain the current session and expose a save or recovery action. |

## 5. Examples

- The complete local study HTML opens the 60 core items on first import. Selecting all levels shows 226 items.
- The same catalog renders 47 comparison groups and makes their 94 version IDs available to practice. Core and revised topics together form a 115-ID union.
- Three eligible items produce a three-question quiz with its actual denominator.
- Answer labels, study hints and counterpart versions become accessible after reveal. Before reveal, an image describes its position as a question image. The book uses question numbers and status.

## 6. Tests

Run `npm run check`, `npm test`, and `npm run test:browser`. Exercise initial import, cancellation, validation, failed replacement, successful replacement, reopening from local storage, and the zero, short and full quiz flows. Use the full local study HTML to confirm the item counts and image display with requests confined to the app origin. Android picker integration and force-stop provide separate test evidence.

Exercise a fresh launch with packaged data and a relaunch after manually choosing different data. Verify that the saved catalog wins on relaunch, the retry screen preserves progress during a transient read failure, and the default build offers the importer.

Exercise v1 to v2 restoration, jumping ahead and revisiting a graded question, reopening the book, deduplicated scope selection, both review modes and clearing or undoing the current list. Verify count and membership persistence across a force-stop. At a narrow viewport, check the four root tabs at both scroll edges and the single-row run dock at default text size. Hold the catalog card and tab controls in WebView to check that the native tap highlight is suppressed. Check text editing and visible keyboard focus separately so the long-press treatment stays scoped to controls and read-only media.

## 7. Import and navigation examples

Resolve `await HysilensCatalog.importFile(file)` and then `await HysilensCatalog.replace(bank)` before showing the new catalog. A cancelled or invalid selection leaves the previous IndexedDB record available on restart.

Use `HysilensCatalog.parseHTML` on the packaged text and activate the resulting catalog through the usual startup path. Reserve `replace` for a valid file explicitly selected by the user.

A detail or overlay returns `true` after scheduling a history back operation. A catalog root returns `false` immediately. Forward that Boolean to the native callback so each back input has one owner. Store page history scroll and focus from the `#main` scroller. The book stores a question index from the run so changing viewport dimensions still recovers the same part of the queue.

List details store `detailIds` and `detailIndex` in the in-page history entry. Capture the ordered IDs from the opened list. Previous, next and the detail book replace the detail entry so one Back returns to the origin. For example, with visible IDs `[G1-01, G1-02]`, switching from `G1-01` to an out-of-scope 2013 counterpart changes the displayed ID and retains index 0. Next then opens `G1-02`. Use the displayed ID for favorite and mastery changes, then re-evaluate the origin list on return.

For grading, pass the current token and permanent question ID.

```js
const next = engine.reduce(state, { type: 'grade', token: state.run.token, id: engine.currentId(state.run), ok: true });
```

A token from a previous run yields the original state, even when the same ID appears again.
