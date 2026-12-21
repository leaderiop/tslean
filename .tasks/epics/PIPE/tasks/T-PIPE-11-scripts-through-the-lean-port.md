---
id: T-PIPE-11
title: "Scripts and check steps that still spawn the resolved lake binary go through the LeanToolchain port; seam rule L1 covers scripts"
phase: PIPE
lane: evidence
status: done
owner: wf120-impl-T-PIPE-11
claimed_at: 2026-12-21T19:58Z
size: M
priority: normal
depends_on: [T-PIPE-06, T-RUN-07, T-P4-13, T-P4-28]
human_gate: null
touches:
  - "scripts/check-lean-seam.mjs"
  - "scripts/gen-lean-tokens.mjs"
  - "scripts/drt-mutation.mjs"
  - "spec/scripts/extraction-dashboard.ts"
  - "scripts/check-steps/50-lake-tslean.mjs"
  - "scripts/check-steps/51-lake-tslean-tests.mjs"
  - "scripts/check-steps/52-lake-tslean-examples.mjs"
  - "scripts/check-steps/75-lake-corpus.mjs"
  - "scripts/check-steps/76-lake-proofs.mjs"
  - "scripts/check-steps/80-lake-oracle.mjs"
  - "packages/cli/test/lean-toolchain.test.ts"
  - "scripts/lib/lean-run.mjs"
  - "tests/pipe-11-lean-run.test.ts"
  - "tests/pipe-11-drt-build.test.ts"
  - "scripts/test262-subset.mjs"
kpis: []
adrs: [ADR-EL-002, ADR-EL-003]
evidence: []
ccr: null
decision: [D-07, D-12]
findings: [C07.15]
fulfils: []
relates: [T-PIPE-01, T-PIPE-06]
---

# T-PIPE-11 — Scripts spawn lake through the port; rule L1 sees them

> **Filed under PROTOCOL §6.5** from the T-PIPE-06 implementer. D-12 L1 says no file under `packages/`, `scripts/`, `spec/scripts/` or `tests/` spawns `lake` or `lean` outside `packages/cli/src/lean/**`. T-PIPE-01 left the scripts below spawning the path `resolveLake()` returns (`spawnSync(resolveLake().path, …)`, `spawnSync(lakeBin, …)`). The gate's L1 matched only the literal spellings (`.elan/bin`, `spawn("lake")`), so these were invisible. T-PIPE-06 extended L1 to a spawn whose command is a variable or call named for lake/lean, scanned under `packages/` only, and converted the three package test files it found (`oracle-post-state.test.ts`, `cli/test/cross-module-ref.test.ts`, `cli/test/axiom-audit.test.ts`). The scripts stay, because `EXEMPT_UNTIL` must hold `src/` alone.

## Goal
Every script and check step reaches Lean through `packages/cli/src/lean/index.ts`; the L1 variable-spawn scan covers `scripts/`, `spec/scripts/` and `tests/` too.

## Why
- **C07.15.** Nine files spawn the resolved lake themselves: `scripts/gen-lean-tokens.mjs:50,52`, `scripts/drt-mutation.mjs:825`, `spec/scripts/extraction-dashboard.ts:59`, and check steps 50, 51, 52, 75, 76 and 80 (`rg -P '\b(?:spawn|spawnSync|execSync|execFile|execFileSync|fork)\s*\(\s*(lake\.path|resolveLake\(\)\.path|lakeBin)' scripts spec/scripts`). Each is a private adapter with its own argument list and output handling.
- Several check steps stream lake's output to the console (`stdio: "inherit"`); the port captures it. The conversion must print the run's diagnostics and lines on failure so the gate's output keeps its information.

## Findings addressed
- **C07.15** (new, `.tasks/FINDINGS.md`): fully.

## Decision
- **D-12 L1**: one spawner. Nothing is re-decided; this finishes it for the scripts.

## Read first
- `scripts/check-lean-seam.mjs` (`SPAWN_LAKE_VAR`, `LAKE_NAME`), `packages/cli/src/lean/toolchain.ts` (`LeanToolchain`, `processToolchain`).
- The nine call sites above and `scripts/check-steps/50-lake-tslean.mjs` for the shape.

## Deliverables
- The nine files call `processToolchain(resolveLake(), …).build/elaborate` and print `run.diagnostics` and `run.lines` when `run.exit !== 0`. A step that needs a live stream keeps the exit code and the failure text; timeouts are carried over unchanged.
- `scripts/check-lean-seam.mjs`: the variable-spawn scan applies to every scanned file outside the module, not `packages/` only. `EXEMPT_UNTIL` stays `src/` alone.
- `packages/cli/test/lean-toolchain.test.ts`: the L1 variable-spawn case also covers a `scripts/` file.

## Instructions
1. Convert one file at a time and run the script or step alone after each.
2. Widen the scan, then run `node scripts/check-lean-seam.mjs`: exit 0.
3. Scratch-prove red: `scripts/tmp.mjs` containing `spawnSync(lakeBin, ["build"])` → exit 1, `L1`.

## Tests replaced (deleted / moved)
- **New:** the `scripts/` case in the L1 variable-spawn test. **Deleted:** nothing. **Kept:** check steps 50 to 82 run green.

## Acceptance criteria
- [x] `rg -P '\b(?:spawn|spawnSync|execSync|execFile|execFileSync|fork)\s*\(\s*(lake\.path|resolveLake\(\)\.path|lakeBin)' scripts spec/scripts tests` → no match.
- [x] `node scripts/check-lean-seam.mjs` → exit 0; the scratch violation in step 3 → exit 1.
- [x] `pnpm vitest run packages/cli/test/lean-toolchain.test.ts` → passes.
- [x] `pnpm check` exits 0; `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- A check step's console output is its evidence on failure; do not swallow lake's text.
- Do not widen the module (D-12): a script that needs something the port lacks is a plan change.

## Out of scope
- New toolchain capabilities; `src/` (legacy, P7).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-21T21:56Z · wf121-impl-T-PIPE-11 (continues wf120-impl-T-PIPE-11) · in-progress → review
- Did: check steps 50/51/52/75/76/80, `gen-lean-tokens`, `drt-mutation`, `extraction-dashboard` and `test262-subset` reach lake through `processToolchain(resolveLake())`; on failure they print `run.diagnostics` and `run.lines` (`scripts/lib/lean-run.mjs`). `check-lean-seam` applies the L1 variable-spawn scan to every file outside the module; `EXEMPT_UNTIL` is unchanged. New: the `scripts/` case in `lean-toolchain.test.ts`, `tests/pipe-11-lean-run.test.ts`, `tests/pipe-11-drt-build.test.ts` (both in `SPAWNING_TESTS`).
- Acceptance:
  - the `rg -P` command → exit 1, no match
  - `node scripts/check-lean-seam.mjs` → exit 0 (2131 files, 1 frozen exemption); with a scratch `scripts/tmp.mjs` holding `spawnSync(lakeBin, ["build"])` → exit 1, `scripts/tmp.mjs:2: L1 spawns` (file removed)
  - `npx vitest run packages/cli/test/lean-toolchain.test.ts tests/pipe-11-lean-run.test.ts` → exit 0
  - `node scripts/check-plan.mjs` → exit 0; `pnpm check` exits 0: deferred to §9 step 5
- Full check (§7 exception (a), the diff touches `scripts/**`): run 1 → exit 1, one unexpected failure caused by this branch: `tests/run-check.test.ts` "the listed set", because `pipe-11-lean-run.test.ts` spawned `scripts/drt-mutation.mjs` and a file that does so must be excluded on CI. Fixed by testing the oracle build in process with the DRT run stubbed (no mutant runs), in `pipe-11-drt-build.test.ts`. Run 2, on the tree below → exit 0; 17614 passed, 3 known failures, ratchet OK, all check steps ok. It includes the whole `packages/cli` suite.
- Cheap gates: `pnpm typecheck:packages` → 0; `check-front-hygiene` → 0; `check-plan --touches-diff T-PIPE-11` → 17 paths, all inside; `gen-lean-tokens --check` → 0 (223 tokens, table unchanged)
- Real-Lean runs: `test262-subset` output byte-identical to `main`'s version of the script (99.61 %); `drt-mutation --only apps/authorization-service.ts#authorize:if-negate:0` → killed, 0 errors (before the last commit, which changes tests only)
- Tree: 321ab81c9027859d5837ee140188a5e0356210d5; commit 061081f03, base 069b017de
- Baseline-only: yes (the 3 `evaluate-decision.differential` tests)
- Probes: 30 hand-applied mutants, 30 killed, 0 survivors (the 8 on `drt-mutation` and the dashboard repeated after the test move). Mutation → killing test:
  - `lean-run.mjs`: exit guard inverted or removed; empty-text guard removed, text not printed; heading guard removed, heading not printed; exit code replaced by 1; `lines` or `diagnostics` dropped → `pipe-11-lean-run` "scripts/lib/lean-run.mjs"
  - `check-lean-seam.mjs`: scan back to `packages/` only; module not excluded; `src/` exemption dropped → `lean-toolchain` "L1: a script, check step, spec script or root test …"
  - `drt-mutation.mjs` `buildTree`: `ok` inverted, `ok` always true, log emptied, error rethrown, toolchain resolved inside the `try` → `pipe-11-drt-build`
  - `gen-lean-tokens`, `test262-subset`: each of the two exit guards removed → its own case in `pipe-11-lean-run`
  - `extraction-dashboard`: exit test inverted or always true, lean text dropped → its two cases in `pipe-11-lean-run`
  - steps 50/51/52/75/76/80: the build's exit code ignored → `pipe-11-lean-run` "<step>: exits with lake's code …"
- Regenerated artifacts: unchanged (none listed; the full check left the tree clean)
- Hubs: none held
- Flakes: none
- Evidence: this entry
- Deviations: (1) `scripts/test262-subset.mjs` is a tenth call site the task's `rg` missed (amend dbb5c2158); it now finds lake with `resolveLake()` (`TSL_LAKE`, not the old `LAKE` variable, which nothing in the repository sets). (2) touches +`tests/pipe-11-drt-build.test.ts` (amend 069b017de). (3) Commits made in this session carry the trailer `Co-Authored-By: Claude Code`, as the session's attribution setting requires, not the model name the wave prompt gave.
- Open: `buildAsync` starts lake in its own process group, so Ctrl-C on `drt-mutation` no longer reaches a running `lake build`; that build finishes by itself. Passing an abort signal would fix it; not filed.
- Next: `scripts/drt-mutation.mjs` changed, so the §9 DRT sampling exception applies to the reviewer if the full command is an acceptance command (here it is not). The diff matches §7 exception (a): `train: solo`.

### 2026-12-21T22:00Z · wf121-rev-T-PIPE-11 (reviewer) · review → in-progress
- Verdict: **changes requested** (one missing test; no defect found in the converted code). Not rebased, no full check run.
- Findings:
  - [ ] **F1 (required).** No test sees which program `spec/scripts/extraction-dashboard.ts` hands to Lean. The mutant `lean.elaborate(…, { …, text: "" })` survives `tests/pipe-11-lean-run.test.ts`, and it is silent in the gate: with real Lean and a type error appended to every generated module, the script exits 2; with the mutant added it exits 0 and writes a byte-identical `.reports/data/extraction-dashboard.json`. The positive-corpus compile check would then prove nothing. Fix: make the fake lake pass `env lean <file>` only when the file holds the generated module (or have it echo the file, and assert its text), then re-run the mutant → killed.
  - [ ] **F2 (same round, cheap).** No test in `tests/pipe-11-drt-build.test.ts` sees the workspace of the oracle build: `buildAsync(REPOSITORY, …)` for `buildAsync(dir, …)` survives. A real run does expose it (the known-killed mutant `authorize:if-negate:0` is reported survived, exit 1), so it is not silent. Fix: have the fake lake report `$PWD` and assert it is the scratch tree, not the repository.
- Acceptance: the `rg -P` command → 1, no match; `check-lean-seam` → 0, scratch `scripts/tmp.mjs` → 1 with `L1`; `lean-toolchain`, the two `pipe-11` files, `vitest-projects` and `run-check` tests → 91 passed; `check-plan` → 0; `pnpm check`: not run (§9 step 5 runs only when approving)
- Cheap gates: `typecheck:packages` → 0; `check-front-hygiene` → 0; `--touches-diff` → 17 paths, all inside; tracker diff empty; steps 50, 51, 52, 75, 76, 80, 82 → 0
- Compared with `main`: `test262-subset` stdout and stderr byte-identical; `gen-lean-tokens --check` → 0 in both. Step 51 on a really broken `TsLean/Tests/Array.lean` prints every line of the raw `lake build` output, reordered (diagnostics first), and the heading. `drt-mutation --only apps/authorization-service.ts#authorize:if-negate:0` → killed.
- Probes: 19 distinct mutants, 14 killed, 5 survivors: F1; F2; and three that a real run of the script fails on or that change nothing today, no action needed: `test262-subset` without its `#eval` (no results), `test262-subset` reading `run.lines` only (equivalent while the driver emits no diagnostic), `gen-lean-tokens` with a shorter build target list (visible only when the libraries are not built).
- Deviations: (1) `test262-subset.mjs` as a tenth call site: accepted. (2) touches amend 069b017de: accepted. (3) commit trailer: accepted. (4) Ctrl-C no longer reaches a running `lake build` under `drt-mutation`: accepted as a recorded risk (developer script, the build ends by itself).
- Flakes: none
- Next: fix F1 and F2 in the two test files (inside touches), then back to review. The next review repeats §9 steps 1-4 on the new diff, then rebases and runs the solo full gate (§7 exception (a)).

### 2026-12-21T22:02Z · wf121-impl-T-PIPE-11 (implementer) · in-progress → review
- Did: both review findings, in the two test files only; no script changed.
  - **F1 fixed** (`tests/pipe-11-lean-run.test.ts`): the fake lake keeps a copy of the program that `lake env lean <program>` was given, and the new test "the program Lean elaborates is the module generated from the corpus file" compares it, whole text, with `emitModule(extractModule(<corpus file>))` computed in the test.
  - **F2 fixed** (`tests/pipe-11-drt-build.test.ts`): the fake lake reports its working directory, and the new test "the oracle is built once, in the scratch tree, never in the repository or the corpus root" asserts one build, in a `tsl-drt-mutation-XXXXXX` directory directly under the temporary directory. The "failed oracle build" case now uses `toMatchObject` on the same three fields, because `baseline` also returns the report's path.
- Acceptance:
  - `npx vitest run tests/pipe-11-lean-run.test.ts tests/pipe-11-drt-build.test.ts packages/cli/test/lean-toolchain.test.ts tests/vitest-projects.test.ts tests/run-check.test.ts` → exit 0, 93 passed
  - `node scripts/check-lean-seam.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (trackers stale on the branch, by design)
  - `pnpm check`: deferred to §9 step 5 (not re-run this round: the diff since the last review is two test files)
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs --touches-diff T-PIPE-11` → 0, 17 paths, all inside. The whole `packages/cli` suite and the lake check steps were not re-run: no file they read changed this round.
- Tree: base 069b017de, not rebased
- Baseline-only: not applicable (no full check this round)
- Probes: 4 mutants, 4 killed, each by its one new test, each reverted:
  - F1 `text: leanSrc` → `text: ""` in the dashboard's `lean.elaborate` → "the program Lean elaborates …"
  - `text: leanSrc.slice(0, 200)` → same test
  - F2 `buildAsync(dir, …)` → `buildAsync(REPOSITORY, …)` → "the oracle is built once …"
  - `build(base)` → `build(root)` (the `--root` corpus instead of the scratch tree) → same test
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: this entry
- Deviations: the commit trailer is `Co-Authored-By: Claude Code`, as in the previous round
- Open: none new
- Next: re-review per §9; `train: solo` (§7 exception (a)).

### 2026-12-21T23:53Z · wf121-rev-T-PIPE-11 (reviewer) · review → done
- Verdict: **approved (solo)**; `train: solo` (§7 exception (a)). F1 and F2 closed.
- Acceptance:
  - the `rg -P` command → exit 1, no match
  - `node scripts/check-lean-seam.mjs` → exit 0; with a scratch `scripts/tmp.mjs` → exit 1, `scripts/tmp.mjs:2: L1 spawns` (file removed)
  - `npx vitest run` on `lean-toolchain`, the two `pipe-11` files, `vitest-projects`, `run-check` → exit 0, 93 passed
  - `node scripts/check-plan.mjs` → exit 0
  - full gate (§9 step 5, once, detached, on a2cad03b3, tree 5cbe6647, base 66b233ecc; load 17.5 at the start, up to 75 during the run): `pnpm check` → exit 1; 98 steps, only `vitest` failed; 17619 tests, 4 failed: the 3 known `evaluate-decision.differential` tests and 1 load flake (below). `extraction-dashboard`: 32/32 compiled through real Lean, 0 misfires. The tree stayed clean.
- Main moved twice after the full run, never in `packages/cli`:
  - T-P5-19, T-P6-55 (front, translate, tsir, lean, spec): on the rebased tree `npx vitest run packages/front packages/translate packages/tsir` plus the task's and the root guard tests → 14594 passed; steps 50, 51, 52, 71 (both), 72, 73, 74, 75, 76, 80 (both), 81, 88 → 0; `gen-lean-tokens --check` → 0
  - T-TRK-09 (check-step 87): steps 11, 77, 78, 79, 82 to 87, 89, 90 → 0; the task's tests, `run-check` and `vitest-projects` → 0
  - after each rebase: `typecheck:packages`, `check-registries`, `check-links`, `check-ccr` → 0
- Cheap gates: `typecheck:packages` → 0; `check-front-hygiene` → 0; `--touches-diff` → 17 paths, all inside; tracker diff empty
- Tree: cd642b32e7ec126bdbda6e507921b8e0e3dea9ad before this entry; base 3edf2373ebc755be415a4e790a6407f970694947
- Baseline-only: yes, plus one load flake
- Probes: 14 mutants, 14 killed, 0 survivors. Dashboard: program text `""`, the TypeScript source, a trailing comment added, lean text dropped from the misfire. `drt-mutation`: build in `REPOSITORY`, in `process.cwd()`, wrong target, built twice. `lean-run.mjs`: order swapped, exit code 0. Seam scan back to `packages/` only. Of the new tests: the fake lake recording nothing, a constant expected program, a constant working directory.
- Regenerated artifacts: none listed; unchanged
- Flakes: `packages/cli/test/drt-gate.test.ts` "a request that never answers is div? (outside) …" (300 ms request budget; recorded before in T-P2-80, T-P4-14, T-P6-66), re-run alone once → passed (load 31.33 before, 30.76 after)
- Evidence: this entry
- Deviations: the four of the first review stay accepted
- Open: none new
- Next: none
