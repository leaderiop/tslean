---
id: T-TRK-15
title: "The spec-bench scratch directories live under os.tmpdir(), not the project root; the purity guard stays strict"
phase: TRK
lane: process
status: in-progress
owner: wf122-impl-T-TRK-15
claimed_at: 2026-12-22T03:11Z
size: S
priority: normal
depends_on: [T-TRK-08, T-TRK-09, T-RUN-05, T-P3-13, T-BLT-23, T-P0-27, T-P0-45, T-P0-79, T-P6-20, T-P5-20]
human_gate: null
touches:
  - "packages/front/src/specs.ts"
  - "packages/front/test/specs.test.ts"
  - "packages/front/test/specs-scratch.test.ts"
  - "packages/front/test/specs-wiring.test.ts"
  - "packages/front/test/mutation-specs-effects-specs.test.ts"
  - "tests/test-tree-purity.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T16]
fulfils: []
relates: [T-TRK-04, T-TRK-08, T-PS-13, T-PS-22]
---

# T-TRK-15 — Spec scratch directories move under os.tmpdir()

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-BLT-03 reviewer's report, item (5) (`[claude-filer19]`).
>
> **Checked first, per §6.5:** T-TRK-08 (done) recorded `.ts-lean-specs-*` in the project root as an ACCEPTED exception to the purity guard (with an owner-file cleanup, T-PS-13/T-PS-22). That exception now causes a real flake, so it is not accepted any longer. Open tasks touching `packages/front/src/specs.ts`: T-RUN-05 and T-P3-13 (both listed in `depends_on`, V8), and T-TRK-09 touches `tests/test-tree-purity.test.ts` (listed, V8).

## Goal
`packages/front/src/specs.ts` creates its transient `.ts-lean-specs-*` project directories under `os.tmpdir()` (a `mkdtemp` there), never in the project root, and `tests/test-tree-purity.test.ts` no longer carries (or needs) an exception for them. The purity guard stays strict: it still fails on any file or directory that appears, changes or disappears under the repository root during a test run.

## Why
`tests/test-tree-purity.test.ts` ("identical before, inside and after a call") failed one full `pnpm check` because the parallel cli `analyze-bigint` test runs the spec bench, which creates `.ts-lean-specs-*` in the project ROOT (`specs.ts` around :870) while the purity test snapshots the tree. It passes alone. The root placement exists so the spec project can resolve the user's `tsconfig`, `node_modules` and `@types`; the scratch project must keep resolving them from the real root by absolute `extends`/`paths`/`typeRoots` (the pattern T-TRK-08 used for `el-check-*`), or by a `rootDir` option, without a file in the project root.

## Findings addressed
- T16: the accepted exception is removed.

## Decision
- D-01: tests and scripts never write inside the tree other tests walk (T5, T8, T9 are the same class).

## Read first
`packages/front/src/specs.ts` (:707-780 the directory naming, owner file and cleanup; :860-880 creation), `tests/test-tree-purity.test.ts`, `.tasks/epics/TRK/tasks/T-TRK-08-scripts-mutate-copies.md` (the recorded exception), T-PS-13/T-PS-18/T-PS-22 (owner-file and signal cleanup, which must keep working in the new location; stale-directory sweeping must scan the new location and still honour the legacy root names once).

## Deliverables
- `specs.ts`: scratch parent is `os.tmpdir()`; the owner-file and stale-sweep logic unchanged in behaviour (including the SIGKILL case of T-PS-22); the sweep also removes legacy root-level directories it owns.
- `packages/front/test/specs-scratch.test.ts`: while a spec bench runs, `readdirSync(root)` before/during/after is identical, and the scratch directory is under `os.tmpdir()`; a project whose `tsconfig` extends a base with `types`/`paths` still resolves from the new location.
- `tests/test-tree-purity.test.ts`: the exception for `.ts-lean-specs-*` is deleted (strict).
- Mutation proof: set the parent back to the project root; `specs-scratch.test.ts` and the purity test fail (the latter by running the bench beside it).

## Tests replaced (deleted / moved)
- **New at the interface:** as in Deliverables.
- **Deleted:** none.
- **Kept unchanged (regression guards):** every existing test of the touched files passes untouched.

## Acceptance criteria
- [ ] `pnpm vitest run packages/front/test/specs.test.ts packages/front/test/specs-scratch.test.ts tests/test-tree-purity.test.ts` passes; the root-parent mutation fails them
- [ ] `rg -n "ts-lean-specs" tests/test-tree-purity.test.ts` → no exception remains
- [ ] Three consecutive full `pnpm check` runs, or the purity test run beside `analyze-bigint` 10 times, show no flake — recorded in the handoff
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs --check-trackers` exits 0 on `main` after the merge

## Out of scope
- Mutation demos and fixtures (T-TRK-07/08/09). The `el-check-*` directory (T-TRK-08).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-13T05:38Z · wf54-impl-T-P6-20 · todo (plan amendment, D-01 V10)
- depends_on gains T-P6-20: its branch adds `packages/front/src/specs.ts` to its touches (PROTOCOL §6.3). The new TSIR expression kind `rel` (tsir/0.13) must be classified in the exhaustive spec call guard of `specs.ts` (`case "rel":`, one line), so an open `.tasks` task touching that file waits on the in-flight `.plan` task (V10). No other change to this task.

### 2026-12-18T01:42Z · wf109-impl-T-P5-20 · todo (plan amendment, D-01 V10)
- depends_on gains T-P5-20: both tasks touch `tests/test-tree-purity.test.ts` (T-P5-20's Pitfalls: whichever is claimed second rebases onto the first). T-P5-20 is claimed first, so this open `.tasks` task waits on the in-flight `.plan` task (V10). No other change to this task.
