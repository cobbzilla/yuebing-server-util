# Code Review: yuebing-server-util

Reviewed: 2026-11-29 (fresh clone of origin/master, 3e09273 / 2023-09-24). Scope: the whole repo (`src/connect.ts`, `src/index.ts`, `package.json`).

> **Status (2026-11-29):** as part of applying yuebing-scan's SC1 (the workspace dependency refresh), this repo was updated to build against yuebing-model 2.8.0 (typedef 3.x): peerDependencies declared (mobiletto-base ^2.3.4, yuebing-model ^2.8.0 — resolved locally via `file:../yuebing-model` until published), `release` script added, version 1.0.5. No code changes were needed (`Volume_*` types are unchanged). Note that yuebing-model now **redacts volume secrets**: every caller of `connectVolume` must load volumes with `noRedact` (yuebing-scan does as of its SC-fix pass). **The findings below are otherwise still open.**

## SU1. Generic volumes: the `opts` JSON string is nested unparsed — the target driver never sees its options (MEDIUM-HIGH, verify)

`src/connect.ts` (`GenericConfigResolver`): yuebing-model defines `generic.opts` as a **string** (JSON, up to 128KB), but the resolver passes `opts: { driver: cfg.driver, opts: cfg.opts ? cfg.opts : {} }` — the raw string lands at `opts.opts`, while mobiletto-driver-generic forwards the whole `opts` object to the target driver's factory, which reads `opts.bucket`/`opts.region`/etc. at the **top level**. As written, a generic volume's options are invisible to the target driver (an S3-via-generic volume has no bucket). **Suggested change:**

```ts
opts: (cfg: Volume_genericType) => ({
    driver: cfg.driver,
    ...(cfg.opts ? JSON.parse(cfg.opts) : {}),
}),
```

with a try/catch naming the volume on malformed JSON. Verify against the app's actual usage of generic volumes (it's possible nothing uses them — which is itself worth knowing before the refactor).

## SU2. Connection cache: no invalidation, no cleanup, leaked loser on races (MEDIUM)

`src/connect.ts` (`connectVolume`):

- `VOLUME_CONNECTIONS` never evicts — volume config edits (credentials rotated, bucket changed) silently keep serving the old connection until process restart. Add `disconnectVolume(name)` (calling the connection's `destroy()` so redis/queue resources close) and have the app's volume-update path call it; alternatively key the cache by `name + _meta.version`.
- Two concurrent `connectVolume` calls for the same volume both build connections; the loser is dropped *uncached but undestroyed* — mobiletto connections can hold Redis clients/queues (encrypted volumes). Single-flight it (cache the in-flight promise) or `destroy()` the loser.
- A failed connect is retried on every call (no negative cache) — fine, but note each failure may leave partially-initialized mobiletto state; rely on mobiletto's own connect-failure cleanup.

## SU3. Missing guards around volume shape (LOW-MEDIUM)

`resolveConnectionConfig`: `CONFIG_RESOLVERS[volume.type]` is undefined for an unknown type and `volume[volume.type]` can be missing (bad data, or a **redacted** read once yuebing-model's YB-M3 lands) — both produce bare TypeErrors. Guard with messages naming the volume, and document (jsdoc + CLAUDE.md, done) that volumes must be loaded `noRedact`. The encryption branch quietly substitutes `key: ""` when `encryptionEnable` is set without a key — mobiletto will throw "invalid encryption key", which is fine, but pre-checking gives a clearer `{error}` result.

## SU4. Packaging/infra (HIGH for health, trivial)

Zero `dependencies` (`mobiletto-base`, `yuebing-model` are runtime imports in devDeps) — declare them, `mobiletto-base` as peer (shared `instanceof`/single connection registry matters here more than anywhere). No test script/tests (a spec that `connectVolume`s a local volume in a tmpdir and round-trips a file is ~20 lines and also pins SU1's fix for generic→local), no `release` script, `--module es2020` CLI override, no README.

## Suggested fix order

SU4 (scaffolding + the local-volume spec) → SU1 (with a generic→local spec) → SU2 → SU3.
