# Changelog

## 1.2.0 — 2026-12-06

- `find TEXT`: search the phone for files by name (read-only).
- `update`: download the newest `organize.js` from GitHub, syntax-check it, and swap it in (keeps `organize.js.bak`).
- `undo --list` and `undo --run N`: see past runs and undo one specific run instead of only the newest.
- `--only CATS`: organize selected types only (English or Arabic names, e.g. `--only صور,فيديو`).
- `--exclude X`: skip names ending in X (e.g. `--exclude .opus,.tmp`).
- `dupes --min-size KB`: ignore small files when looking for duplicates.
- `--json` output for `report`, `big` and `dupes`.
- Long file names: a name that cannot be created (over 255 bytes) is shortened instead of failing, and ` (1)` suffixes never push a name over the limit.
- Journals: old logs are pruned automatically, but a run that was not undone is never deleted.
- A preview warns when an earlier run is not undone yet.
- `organize` prints a progress line every 250 files and the total size moved.
- Arabic help: `node organize.js help ar`.

## 1.1.0 — 2026-11-25

- `report` command: file count and size per type.
- Safer journal handling and cross-drive moves.

## 1.0.0 — 2026-11-24

- First version: organize, dupes, big, undo.
