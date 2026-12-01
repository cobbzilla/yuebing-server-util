# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this package is

`yuebing-server-util` turns yuebing-model **volume objects into live mobiletto connections**. One real file, `src/connect.ts`:

- `resolveConnectionConfig(volume)` — per-type resolvers (local/s3/b2/generic) map the volume's nested driver config (`volume[volume.type]`) to mobiletto's `(key, secret, opts)`.
- `connectVolume(volume)` — resolves config + optional encryption settings (`encryptionEnable` → `{key, iv, algo}`), calls `mobiletto(type, ...)`, stamps `connection.name = volume.name` (mobiletto-orm identifies storages by `name`), and caches in the module-global `VOLUME_CONNECTIONS`. Errors come back as `{name, type, error}` rather than throwing.

Consumed by yuebing-scan and the yuebing app wherever a Source/Destination/Volume needs to be opened.

## Commands

- Build: `pnpm tsc` → `lib/esm/`. **No test script, no tests**; lint/prettier only. `pnpm release` = tsc + prettier + lint.

## Gotchas

- `VOLUME_CONNECTIONS` is a process-global, **never-invalidated** cache — editing a volume's config doesn't take effect until restart, and there is no disconnect/`destroy()` path.
- Callers must load volumes **unredacted** — yuebing-model (2.8.0) now redacts volume secrets (YB-M3), so a redacted read here silently builds connections with empty credentials. yuebing-scan passes `{ noRedact: true }` at its `connectVolume` call sites; audit any new consumer.
- `mobiletto-base` and `yuebing-model` are **peerDependencies** (^2.3.4 / ^2.8.0); yuebing-model resolves from the sibling checkout (`file:../yuebing-model`) until published.
- The generic-volume resolver nests the volume's `opts` JSON *string* under `opts.opts` without parsing — see REVIEW.md before relying on generic volumes.
