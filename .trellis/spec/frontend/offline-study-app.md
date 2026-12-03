# Offline study app

## 1. Scope

The same static UI runs in a browser and Android WebView. Keep learning and review behavior in the web state engine so both entry points exercise the same code.

## 2. Interfaces

- `HysilensEngine.decodeBank(raw)` validates the runtime catalog shape and indexes items by permanent ID.
- `HysilensEngine.reduce(state, action)` applies local study changes. The page saves the returned snapshot once.
- `window.hysilensBack()` returns a Boolean. The Android activity calls it for system back and finishes its task at the catalog root.

## 3. Contracts

- The catalog URL is `./data/signs.json`. Schema `1` supplies `contentVersion`, `kind` and `items`. Every image URL is relative to the web root and stays under `data/images/`.
- Android packages `./app-version.json` with `version` and `versionCode`. Browser development can serve the page without that generated asset.
- The state key is `hysilens.<kind>.v1`, where `kind` is `study` or `fixture`. A snapshot saves marks, filters, queue, current reveal state and graded results together. The Android asset origin stays fixed across upgrades.
- Marks are exclusive by ID. Answering correctly places the ID in mastered and clears the wrong mark. Answering incorrectly leaves it in wrong review. A quiz samples at most five unique IDs from its starting range.

## 4. Validation and errors

| Condition | Behavior |
| --- | --- |
| Missing catalog, unresolved link, or malformed item | Display a load failure with a retry action. |
| Empty scope | Show a usable empty state. |
| Unrevealed or already advanced question | Ignore stale grading events. |
| Saved snapshot contains IDs absent from the catalog | Preserve valid marks and filters. Restore a run only when its queue is valid. |
| Local storage is unavailable or a write fails | Retain the current session and expose a save or recovery action. |

## 5. Examples

- A default visit to the complete catalog opens the 60 core items.
- Three eligible items produce a three-question quiz with its actual denominator.
- Answer labels and study hints become accessible after reveal. Before reveal, an image describes its position as a question image.

## 6. Tests

Run `npm run check`, `npm test`, and `npm run test:browser`. Verify zero, short and full quizzes, grade guards, boot after reload, native back behavior, and loading the full catalog without external resources. Android installation and force-stop provide separate integration evidence.

## 7. Navigation example

A detail or overlay returns `true` after scheduling a history back operation. A catalog root returns `false` immediately. Forward that Boolean to the native callback so each back input has one owner.
