---
id: T-TRK-15
title: "The spec-bench scratch directories live under os.tmpdir(), not the project root; the purity guard stays strict"
phase: TRK
lane: process
status: done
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
- [x] `pnpm vitest run packages/front/test/specs.test.ts packages/front/test/specs-scratch.test.ts tests/test-tree-purity.test.ts` passes; the root-parent mutation fails them
- [x] `rg -n "ts-lean-specs" tests/test-tree-purity.test.ts` → no exception remains
- [x] Three consecutive full `pnpm check` runs, or the purity test run beside `analyze-bigint` 10 times, show no flake — recorded in the handoff
- [x] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs --check-trackers` exits 0 on `main` after the merge

## Out of scope
- Mutation demos and fixtures (T-TRK-07/08/09). The `el-check-*` directory (T-TRK-08).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-13T05:38Z · wf54-impl-T-P6-20 · todo (plan amendment, D-01 V10)
- depends_on gains T-P6-20: its branch adds `packages/front/src/specs.ts` to its touches (PROTOCOL §6.3). The new TSIR expression kind `rel` (tsir/0.13) must be classified in the exhaustive spec call guard of `specs.ts` (`case "rel":`, one line), so an open `.tasks` task touching that file waits on the in-flight `.plan` task (V10). No other change to this task.

### 2026-12-18T01:42Z · wf109-impl-T-P5-20 · todo (plan amendment, D-01 V10)
- depends_on gains T-P5-20: both tasks touch `tests/test-tree-purity.test.ts` (T-P5-20's Pitfalls: whichever is claimed second rebases onto the first). T-P5-20 is claimed first, so this open `.tasks` task waits on the in-flight `.plan` task (V10). No other change to this task.

### 2026-12-22T04:12Z · wf122-impl-T-TRK-15 · in-progress → review
- Did:
  - `packages/front/src/specs.ts`: the scratch directory is a `mkdtemp` under `os.tmpdir()`. `linkNodeModules` gives the spec project the user's package lookup as symlinks: one nesting level per ancestor of the user's tsconfig, nearest innermost. A scratch `package.json` (`type: module`) keeps the spec file an ES module. The spec project's root is the filesystem root, because the tsconfig must lie under its root (TSL-E005). Every pass sweeps `os.tmpdir()` and, for directories an earlier version left, the project root. Owner names and signal cleanup are unchanged.
  - `packages/front/test/specs-scratch.test.ts` (new, 7 tests, starts no process).
  - `packages/front/test/specs-wiring.test.ts`: each test has its own `TMPDIR` and watches it instead of the root. `packages/front/test/mutation-specs-effects-specs.test.ts`: two titles.
  - `tests/test-tree-purity.test.ts`: the `specs.ts` exception is deleted and the file is still scanned; the header now says check-step 87 runs the mutation-demo poller.
- Acceptance:
  - `npx vitest run packages/front tests/test-tree-purity.test.ts tests/vitest-projects.test.ts packages/cli/test/analyze-bigint.test.ts` (contains the three acceptance files) → exit 0, 190 files, 9091 tests
  - root-parent mutation (M1) → `specs-scratch` and the purity tripwire fail; with three extraction loops on `packages/cli/test/fixtures/analyze-bigint` beside it, 3 dynamic purity tests fail too (T16 reproduced); the same loops on the real code: 10 passed
  - `rg -n "ts-lean-specs" tests/test-tree-purity.test.ts` → exit 1, no match
  - purity test beside `analyze-bigint`, 10 runs → 10 × 37 passed, no flake (run on the `specs.ts` that was reviewed here; only `specs-scratch.test.ts` changed later, plus a rebase)
  - `pnpm check` exits 0 → deferred to §9 step 5; `--check-trackers` on `main` → after the merge
  - `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0; `--touches-diff T-TRK-15` → 0, 6 paths inside
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` for 60, 70, 71-census-freshness, 71-tsir-determinism, 72, 73, 85 → each exit 0
- Tree: code at c379f3296a6aa391d0d11f2156a63a1bf9981440 (commit 81c923416); base 506196ac3
- Baseline-only: not established (no full check run by the implementer)
- Probes: 19 mutations on the final code, 19 killed (`specs-scratch`, `mutation-specs-effects-specs` and the purity test per mutation): parent → root; no / only-nearest / reversed / tsconfig-dir-only / root-based / un-nested link chain; no `package.json`; sweep root only / tmp only; in the sweep: any `node_modules` accepted, links refused, nested not checked as a directory, nested contents unchecked, nested refused, `package.json` not a pass file; the three uses of the filesystem root back to the user's root. One earlier survivor (linking only `node_modules` that exist) was resolved by removing that check: a dangling link resolves to nothing. 22 before/after probe projects (types, exports-only package, ancestors, nodenext, typeRoots, paths, ambient types in specs): identical specs and diagnostics.
- Regenerated artifacts: unchanged
- Flakes: none. The first package run had 1 failure, a defect of my new test: `vi.mock("node:fs")` misses a `specs.ts` already loaded under `isolate: false`. Fixed by wrapping the builtin; the full package run was repeated and is green.
- Evidence: this branch
- Deviations:
  1. The claim was made at 1-minute load 31.5, above the load-24 guard: the claim script printed the load without checking it. Later heavy steps waited for load ≤ 24 at their start, except the mutation loops, the probes and single-file test runs, which did not check.
  2. `specs-wiring.test.ts` and `mutation-specs-effects-specs.test.ts` added to `touches` on `main` (a5a73fc86) before editing: they observed the directory in the root.
  3. Symlinked `node_modules` instead of the task's `typeRoots`: `typeRoots` would replace the user's own and cannot reach a package outside `@types`.
- Open: a spec project on a Windows drive other than the temp directory's is refused with a located TSL-E262 (no common root); not tested, no Windows lane exists.
- Next: review; the diff matches neither §7 exception, so it can take the train.

### 2026-12-22T04:42Z · wf122-rev-T-TRK-15 · review → review (approved, waits for the train)
- Verdict: approved (train)
- Tree: rebased onto main a6443ee17; code at 64dd651d5. Main brought only one plan commit since the implementer's base. Tracker diff empty; `--touches-diff T-TRK-15` → 0, 6 paths inside.
- Acceptance:
  - `pnpm vitest run packages/front/test/specs.test.ts packages/front/test/specs-scratch.test.ts tests/test-tree-purity.test.ts` → 47 passed; root-parent mutant → `specs-scratch` and the purity tripwire fail
  - `rg -n "ts-lean-specs" tests/test-tree-purity.test.ts` → exit 1, no match
  - purity test with `analyze-bigint` in one run, 10 times → 10 × 37 passed
  - T16 reproduced on main's `specs.ts` (three extraction loops on the analyze-bigint fixture, purity test 5 times beside them): 2 to 4 dynamic purity tests fail in each of the 5; same loops on this branch: 5 × 36 passed
  - `pnpm check` exits 0 → the train's full gate; `--check-trackers` on main → after the merge
- Pre-merge gate on the rebased tree, each exit 0: `typecheck:packages`; `check-front-hygiene`; `check-plan`; `vitest run packages/front` + purity + analyze-bigint (9084 passed); the train-bounce guards (312 passed); `packages/tsir` (2109 passed); check-steps 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions.
- Probes:
  - before/after comparison (main's `specs.ts` against this one): 60 spec expressions, each at two repository roots (lib types, ambient types from `typeRoots`, casts, refusals) → identical specs, diagnostics and assumptions; no absolute path in any output, although the spec project's root is now the filesystem root
  - `TMPDIR` with a space, through a symlink, equal to the project root; project reached through a symlink → specs attached, nothing left behind
- Mutations: 11 effective, 10 killed: root parent; tsconfig resolved from the cwd; sweep dropped; removal dropped; CommonJS scratch package; relative link target; foreign file accepted when nested; real `node_modules` accepted; `extends` dropped; synthetic path off by one. Survivor: re-adding the `specs.ts` row to `CWD_SCRATCH_ACCEPTED` (test data; the table never had a stale-row check, not a regression). A twelfth mutant was a no-op of mine and does not count.
- Deviations judged: 1 (claim above the load guard) is a process breach, with no effect on the result. 2 (touches amended on main first) is correct per §6.3. 3 (symlinked `node_modules`, not `typeRoots`) is justified: the exports-only package test cannot pass with `typeRoots`.
- Not blocking:
  - a relative `TMPDIR` now gives a located TSL-E262 (TSL-E003, project not opened) instead of attached specs; it fails closed. `resolve(tmpdir())` would fix it.
  - `specs-wiring.test.ts`: `expect(specDirs()).toEqual([])` is written twice in a row in the SIGKILL test.
- Load: the package gate waited for load ≤ 24; my mutation loop, the before/after probes and the beside-loops did not all check it.
- Regenerated artifacts: none listed, none changed
- Baseline-only: not established (no full check run here)
- train: ready

### 2026-12-22T17:32Z · wf122-train-2 · review → done (merge train, PROTOCOL §9.1)
- full gate: train wf122-train-2, `TSL_CHECK_PROFILE=ci pnpm check` → exit 0, "run-check: all steps passed"; 17461 tests passed, 3 failed (the 3 known `evaluate-decision.differential` tests). Baseline-only: yes. The profile is the one PROTOCOL §14 requires while mutation is deferred: check-step 68 and the Stryker-starting test files did not run.
- Tree of the gate: 538afa09a, this task alone on `main` d2bb6faa8, applied without conflict. R4: no regenerated artifact listed.
- `main` moved during the gate by four plan commits (up to 079691e90: task files and trackers only). Rebased again; `git range-diff` shows all five commits equal. Re-run on that tree, each exit 0: `node scripts/check-plan.mjs`; `--touches-diff T-TRK-15` (6 paths inside); `pnpm typecheck:packages`; `npx vitest run tests/check-plan.test.ts packages/front/test/specs-scratch.test.ts tests/test-tree-purity.test.ts` (265 passed).
- Flakes: none.
- Open: the `--check-trackers` acceptance line is left unticked here because it can only be checked on `main` after the merge; the train runs it there under the lock.
