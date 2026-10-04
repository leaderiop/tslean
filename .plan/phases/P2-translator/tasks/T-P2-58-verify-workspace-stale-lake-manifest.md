---
id: T-P2-58
title: "`verify --project` reuses a workspace whose `lake-manifest.json` pins another checkout of this repository: the build fails, or runs against another `TsLean`"
phase: P2
lane: evidence
status: review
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

- [x] the reproduction above (a workspace whose manifest pins another path) builds against this repository, or is refused with a located usage error, never built against the pinned path
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-10-04T20:23Z · impl-T-PIPE-04 · claimed → review
- Did: delivered by T-PIPE-04 (`.tasks/epics/PIPE/tasks/T-PIPE-04-verify-pipeline.md`, `fulfils: [T-P2-58]`, paired claim and merge, D-01 §3): `prepareWorkspace` (`packages/cli/src/lean/workspace.ts`) removes a `lake-manifest.json` that pins the repository package at a directory other than this repository (resolved against the workspace, symlink spellings equal) or does not parse, before the lakefile is written; Lake regenerates it. A foreign workspace (a `lakefile.lean`, another `lakefile.toml` or `lean-toolchain`) is still refused with a usage error, never modified. The deliverable's separate-repository-path test is the real reproduction in `packages/cli/test/verify.test.ts` ("a workspace whose lake-manifest.json pins another checkout…"), which rewrites the manifest's repository `dir` to `/nonexistent/effect-lean` and runs again.
- Acceptance:
  - the reproduction (manifest pinning another path) → `verify --project` exit 0, `verify: build: pass`, built against this repository (the rewritten manifest pins it); with the rule disabled the test fails with `package directory not found: /nonexistent/effect-lean`
  - `pnpm check` → exit 0 (T-PIPE-04's handoff has the run and the 3 KNOWN-FAILURE lines)
- Tree: see T-PIPE-04's entry
- Baseline-only: yes
- Probes: see T-PIPE-04's entry (manifest rule disabled: the real test and two `prepareWorkspace` tests fail)
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: branch `tsl/T-PIPE-04-verify-pipeline`
- Deviations: none (the deliverable `touches` of this task, `verify.ts` and `verify.test.ts`, are covered by T-PIPE-04's; the rule lives in `lean/workspace.ts` as D-07 Decision 5 says)
- Open: none
- Next: set `done` in the T-PIPE-04 merge commit
