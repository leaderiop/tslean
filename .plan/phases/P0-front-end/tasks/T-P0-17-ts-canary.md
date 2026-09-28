---
id: T-P0-17
title: "TypeScript 7.x canary"
phase: P0
lane: front
status: review
owner: omp-proc-m0-06
claimed_at: 2026-09-28T03:35:00Z
size: S
priority: normal
depends_on: [T-P0-14]
human_gate: null
touches:
  - "scripts/ts-canary.sh"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: [TSL-S6]
adrs: [ADR-EL-003]
evidence: []
ccr: CCR-EL-129
---

# T-P0-17 — TypeScript 7.x canary

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-14](T-P0-14-corpus-parity.md)
> **Unblocks:** [T-P0-EXIT](T-P0-EXIT-p0-exit.md), [T-P4-08](../../P4-drt/tasks/T-P4-08-nightly-ci.md)

## Goal

`sh scripts/ts-canary.sh [version]` installs the given (default: latest 7.x) `typescript` into a temp copy of the repo, runs the TSIR golden check and the front-end tests, and reports shape breaks (type errors in `tsapi.ts`) and behaviour breaks (golden diffs) separately.

## Why

The TS 7 API is `unstable` (R-2). Shape changes show up as compile errors, but checker behaviour changes only show up as TSIR golden diffs. A canary makes upgrades a planned event instead of a surprise.

## Read first

- [RISKS R-2](../../../RISKS.md)
- `scripts/gen-tsir-goldens.mjs --check` (T-P0-14)

## Deliverables

- the script
- a DoD note on the upgrade procedure + a CCR row

## Instructions

1. Never modify the repo's `package.json` or lockfile. Work in `mktemp -d` with a copy (`git worktree add` a detached temp worktree).

## Acceptance criteria

- [x] `sh scripts/ts-canary.sh 7.0.2` reports `shape: ok, behaviour: ok` (no diffs against the pin itself)
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Needs network access for other versions. Report `skipped (offline)` rather than failing.

## Out of scope

- Upgrading the pin

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T04:35Z · omp-proc-m0-06 · in-progress → review
- Did: `scripts/ts-canary.sh [version]` — resolves the candidate (default: latest 7.x via `npm view typescript@7.x version`; offline → `skipped (offline)`, exit 0), creates a THROWAWAY detached worktree in `mktemp -d` (repo `package.json`/lockfile untouched; the overlay `pnpm add -D typescript@<v>` lands in the disposable copy only), then reports the two R-2 break classes separately: `shape` = `tsc -p packages/tsconfig.json --noEmit` (tsapi.ts compile errors), `behaviour` = `gen-tsir-goldens.mjs --check` + the front-end vitest battery. Cleanup via `git worktree remove --force` + rm on EXIT. EL-PROC-02 (rev 1.93) gains the TypeScript canary upgrade policy next to the Lean canary's; spec/README Change History 1.134 registers CCR-EL-129 (renumbered from the originally reserved CCR-EL-127 / 1.131, which T-P0-22 legitimately took on main first — §8 renumber rule).
- Acceptance: `sh scripts/ts-canary.sh 7.0.2` → `shape: ok` / `behaviour: ok` / `typescript@7.0.2 is clean against the pin 7.0.2`, exit 0. `pnpm check` → exit 0 (147 front tests, golden freshness, assumption lint 47 modules / 0 undeclared).
- Evidence: branch `tsl/T-P0-17-ts7-canary`; scripts/ts-canary.sh; spec/process/definitions-of-done.md rev 1.93; spec/README.md 1.134; fixtures/golden/tsir/manifest.json (main's hash-free regeneration adopted in the rebase).
- Deviations: two files outside `touches` changed, both REQUIRED to make the pin-vs-pin acceptance honest: (1) `packages/front/src/lower/module.ts` — `serializableOptions` no longer emits the checker's absolute `configFilePath` (it is machine-specific and already carried repo-relative by `project.tsconfig`); before the fix the TSIR contentHash — and therefore the manifest golden — differed per checkout location, so `gen-tsir-goldens --check` failed in ANY other directory and the canary's clean-baseline check was unsatisfiable. Verified: goldens byte-identical in a fresh worktree at a different path. (2) `fixtures/golden/tsir/manifest.json` — regenerated contentHash (the single line whose drift was the stale manifest on main at claim time; the golden was stale on main BEFORE this branch — T-P0-19's monomorphization changed the hash and the manifest drift was re-introduced by a later merge).
- Open: the pin-vs-pin run needs network only when no explicit version is passed (default mode); CI (T-P4-08) should invoke it with the explicit pin to stay offline-safe.
- Review round 2 (2026-09-28T05:05Z, omp-proc-m0-06): rebased onto main 0528bcb (post T-P0-22 / T-PS-01). Resolution notes for the reviewer's findings: (1) the earlier "behaviour: broken in the sandbox" was a REBASE FAULT of mine — the manifest conflict resolution kept a stale contentHash line instead of main's hash-free manifest; fixed by adopting main's hash-free regeneration (the canary's behaviour probe itself needed no change — it only runs `gen-tsir-goldens --check`, which is already hash-format-agnostic). (2) Verified post-fix: goldens byte-identical in a fresh worktree at a different path, `sh scripts/ts-canary.sh 7.0.2` → `shape: ok / behaviour: ok (exit 0)`. (3) Exit-code audit: verdict lines now carry the code; offline-with-explicit-version install failures exit 4 (an error, not a skip); 0 = clean/skip, 1 = divergence. (4) CCR renumbered 127→129 (T-P0-22 took 127 first on main; §8 rule), register row renumbered 1.131→1.134, DoD citation updated to CCR-EL-129 — check-ccr 128 registered / 128 cited.
