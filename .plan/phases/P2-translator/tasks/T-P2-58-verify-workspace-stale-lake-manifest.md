---
id: T-P2-58
title: "`verify --project` reuses a workspace whose `lake-manifest.json` pins another checkout of this repository: the build fails, or runs against another `TsLean`"
phase: P2
lane: evidence
status: claimed
owner: impl-T-PIPE-04
claimed_at: 2026-10-04T19:29Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/verify.test.ts"
kpis: [TSL-S4]
adrs: []
evidence: []
ccr: null
---

# T-P2-58 — A reused `verify` workspace keeps a stale Lake manifest

> **Status:** `todo` · **Size:** S · **Lane:** evidence · **Priority:** normal
> **Found by:** T-P2-55 (claude-impl-p255, 2026-09-30), running `node scripts/tsl-census.mjs --translate` from the `tsl-T-P2-55` worktree after T-P2-12's run from `tsl-T-P2-12` (since removed).

## Goal

`ts-lean verify --project --workspace <dir>` builds the generated workspace against the `TsLean` of the repository it runs from, whatever an earlier run in the same workspace resolved.

## Why

`verify` regenerates `lakefile.toml` in a workspace it generated earlier (`[[require]] path = <this repository>`), but leaves the `lake-manifest.json` Lake wrote on the earlier run, which pins the dependency's directory. Measured: the census cache `qadi/node_modules/.cache/tsl-census/e2e/workspace` had `lakefile.toml` requiring `…/tsl-T-P2-55` and `lake-manifest.json` pinning `…/tsl-T-P2-12`:

```text
verify: build: fail — lake build TsLeanQadi: 1 error(s)
  error: effect-lean: package directory not found: /Users/…/Perso/tsl-T-P2-12 (no TS declaration located)
tsl-census --translate: 0/564 declarations … (TSL-C1 end to end 0.00 %)
```

Loud here because the old checkout was deleted. If it still existed, the Lean translated by this checkout would be built and audited against the OTHER checkout's `TsLean` library — a different model from the one the report names, silently. The census wrote its report either way (a 0/564 census; that run was discarded, and the census re-run cold with the stale cache moved aside).

## Deliverables

- `verify --project` removes (or regenerates) the `lake-manifest.json` of a workspace it generated before building, or refuses a workspace whose manifest does not match the generated `lakefile.toml`.
- A test: two `verify --project` runs in one workspace from two repository paths (e.g. a copied root) — the second builds against the second.

## Acceptance criteria

- [ ] the reproduction above (a workspace whose manifest pins another path) builds against this repository, or is refused with a located usage error, never built against the pinned path
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
