---
id: T-PIPE-EXIT
title: "Close PIPE: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms"
phase: PIPE
lane: process
status: done
owner: wf126-impl-T-PIPE-EXIT
claimed_at: 2026-12-22T03:09Z
size: S
priority: normal
depends_on: [T-PIPE-01, T-PIPE-02, T-PIPE-03, T-PIPE-04, T-PIPE-05, T-PIPE-06, T-PIPE-07, T-PIPE-08, T-PIPE-09, T-PIPE-10, T-PIPE-11, T-PIPE-12]
human_gate: null
touches:
  - ".tasks/reports/PIPE-exit.md"
  - ".plan/GLOSSARY.md"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-07, D-10, D-12]
findings: []
fulfils: []
relates: [T-P2-58]
---

# T-PIPE-EXIT — Close PIPE: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms

## Goal
Every PIPE task is `done`. `.tasks/reports/PIPE-exit.md` records the measurement of D-07 §Verification, as re-homed by D-10 §4. It also records the deletion check, the test-replacement check, D-12's rules L1–L5 as measured, and the state of the T-P2-58 fulfilment. The epic's domain terms are appended to `.plan/GLOSSARY.md`.

## Why
D-01 §6 requires each epic exit to show, with commands, that the deepening happened (the shallow code is gone and the tests sit at the new interfaces), rather than taking it on trust from the task handoffs.

## Findings addressed
- None directly. The exit re-verifies that C07.1–C07.8, C07.10–C07.14 and the PIPE half of C08.2 are closed. Every finding's closing task must be `done` (`.tasks/TRACKER.md` §5).

## Decision
- D-01 §6 (epic closing tasks) and D-07 §Verification. D-10 §12 (id map). D-12 (H-13 rejected; rules L1–L5 and their Verification section).

## Read first
- `.tasks/decisions/D-07-cli-pipeline-and-toolchain.md` §Verification, and `.tasks/epics/PIPE/README.md` "Exit gate".
- The handoff logs of T-PIPE-01…06, and of T-P2-58 (closed as delivered by T-PIPE-04).
- `.plan/templates/PHASE-EXIT-REPORT.md` (structure to mirror) and `.plan/GLOSSARY.md` (format: term, plain words, precise meaning).

## Deliverables
- **`.tasks/reports/PIPE-exit.md`,** with one section per check below. Each section gives the command, its output (trimmed), and pass or fail.
- **`.plan/GLOSSARY.md`,** appended rows:
  - **Lean toolchain seam:** the `LeanToolchain` port; the only code that spawns `lake`/`lean`.
  - **Recorded scenario:** `tsl-lean-scenario/0`, re-derived by check step 81.
  - **Verify target:** corpus or project.
  - **Type-valid extraction:** the only CLI extraction (ADR-EL-006).

## Instructions
1. **Confirm the tasks are done.** `node .tasks/tracker.mjs` (after T-TRK-01: `node scripts/check-plan.mjs`) shows T-PIPE-01…06 `done` and C07.* closed. T-P2-58 is `done` in `.plan`.
2. **Run the exit checks** and paste each result:
   - **Seam gate:** `node scripts/check-lean-seam.mjs` → exit 0. `EXEMPT_UNTIL` holds only `src/**`.
   - **Toolchain spellings (L1):** `rg -n '\.elan/bin/(lake|lean)' packages scripts spec/scripts tests -g '!packages/cli/src/lean/**'` → no match. That takes 24 `lake` + 2 `lean` spellings to 0 outside the module.
   - **Leaf rules (L2–L5):** `rg -n "^import .* from ['\"]" packages/cli/src/lean | rg -v "from ['\"](node:|\./)"` → no match (L2). `node scripts/check-lean-seam.mjs` passes, and T-PIPE-06's handoff records the red proofs of L1–L5. Re-run any one of them (a scratch violation → exit 1), then revert it.
   - **Single extraction:** `rg -n "extractProgram" packages/cli/src` → only `pipeline/extract.ts`. The structural test in `pipeline.test.ts` passes.
   - **Probes:**
     - `TSL_LAKE=/nonexistent pnpm ts-lean verify --report /tmp/x.json` → exit 2, naming the path;
     - `pnpm ts-lean analyze --project packages/cli/test/fixtures/analyze-ill-typed/tsconfig.json` → exit 2;
     - the T-P2-58 real reproduction in `verify.test.ts` → pass;
     - a `PATH` holding a fake `lake` whose `lean --version` differs → `verify` exits 2 with the mismatch message.
   - **Metrics:**
     - `wc -l packages/cli/src/commands/verify.ts`, expected about 450 plus the report code (record the value);
     - lakefile readers: `rg -n "lakefile\.toml" packages --glob '*.ts'`, where only the toolchain module reads it (1 reader, down from 3);
     - `TSL_LAKE=/nonexistent pnpm vitest run packages/cli/test/pipeline.test.ts` → pass.
   - **Gates:** `node scripts/lean-scenarios.mjs --check` → exit 0, and step 81 is green in `pnpm check`.
   - **Deletion check:** `rg -n 'const LAKE\b|lakePath|runTool\(|lakeSrcDir|repositoryPackage|verifyCorpus|verifyProject|function checkLean|libraryConfig|check-lean-axioms: \(\\S' packages scripts` → no match.
   - **Test replacement:**
     - `verify.test.ts` no longer contains `describe("ts-lean verify on a broken proof`;
     - `packages/drt/test/run.test.ts` imports nothing from `cli`;
     - `pipeline.test.ts`, `lean-scenarios.test.ts`, `lean-audit.test.ts` and `lean-toolchain.test.ts` exist and pass;
     - the axiom-audit red gates still run on real Lean.
   - **H-13:** record "resolved 2026-10-01, rejected (D-12)" and whether D-12's revisit trigger has fired (a second package needing Lean in shipped code, or a publish plan). If it has, file the promotion as a new task under a new gate.
3. **Append the glossary rows.**
4. **Write the report and finish.** Write `.tasks/reports/PIPE-exit.md`, run `pnpm check`, and run `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)
- **New at the interface:** none (verification only).
- **Deleted:** none.
- **Kept unchanged (regression guards):** everything the PIPE tasks left.

## Acceptance criteria
- [x] `.tasks/reports/PIPE-exit.md` exists, with every check of Instructions step 2 recorded as pass (command + output).
- [x] `.plan/GLOSSARY.md` has the four new rows, in alphabetical position.
- [x] `pnpm check` exits 0.
- [x] `node .tasks/tracker.mjs` exits 0, and every C07.* finding shows `closed`.

## Pitfalls
- **Fix nothing here.** A failing check reopens the task that owns it (PROTOCOL §9 changes-requested). Record it in the report and set this task `blocked`.

## Out of scope
- Any code change.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-22T03:21Z · wf122-impl-T-PIPE-EXIT · in-progress → blocked
- Blocked by: **T-PIPE-12** (C07.16, filed in this commit). Unblocks when it is `done`.
- Why: D-12 L1 (one spawner) does not hold. `scripts/run-check.mjs:642`, `scripts/tsl-census-e2e.mjs:389` and `scripts/dpg1-pack.mjs:77` run the resolved `lake` outside the toolchain module, and check step 82 passes on them. This task may not change code (Pitfalls).
- Every command listed in Instructions step 2 was run; the measurements and the draft report are on the branch `tsl/T-PIPE-EXIT-pipe-exit`.
- Next: after T-PIPE-12 merges, rebase the branch, re-run the exit checks, finish the report.

### 2026-12-22T03:22Z · wf122-impl-T-PIPE-EXIT · blocked (measurements)
- Did: `.tasks/reports/PIPE-exit.md` (draft, verdict "not closed"), `.plan/GLOSSARY.md` (four terms). No code changed. This was a new claim: no earlier branch or reviewer finding existed.
- Acceptance (left unticked while blocked; detail in the report):
  - exit checks of step 2: all give the expected result except the literal deletion pattern (four matches, all in `lean-toolchain.test.ts`, none the deleted code). D-12 L1 fails outside the listed commands (report §2)
  - glossary: four rows, alphabetical
  - `node .tasks/tracker.mjs` → exit 0 on `main` before the filing; C07.16 is now open
  - `pnpm check` → deferred to §9 step 5, after the unblock
- Commands: `check-lean-seam` → 0; `lean-scenarios --check` → 0 (12 equal); steps 81, 82, 85 → 0; the six seam and pipeline test files → 247 passed; `verify.test.ts` → 42 passed; `pipeline.test.ts` with `TSL_LAKE=/nonexistent` → 60 passed; four probes → as specified; red proofs of L1 to L5 → exit 1 each, scratch files removed
- Cheap gates (rebased on c0d58a1ea): `typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff` (2 paths), `tests/check-plan.test.ts` → 0
- Baseline-only: n/a (no full check)
- Probes: no implementation, so no implementer mutations
- Regenerated artifacts: unchanged
- Flakes: none (1-minute load 17 to 41 during the runs)
- Deviations: the T-PIPE-06 review entry names a T-PIPE-11 amendment that is in no commit; the append-only entry was left as it is
- Next: T-PIPE-12, then rebase, re-measure and finish the report; `train: solo` (epic exit)

### 2026-12-22T13:02Z · wf126-impl-T-PIPE-EXIT · in-progress → review
- Did: unblocked on `main` (a3f36ebc2, T-PIPE-12 `done`), rebased, ran every check of Instructions step 2 again, and rewrote `.tasks/reports/PIPE-exit.md` with the new results. The four glossary rows are unchanged.
- Acceptance:
  - Report: every check of step 2 recorded with command and result, all PASS. **One needs the reviewer's ruling:** the deletion `rg` prints 5 lines, not zero, all in `packages/cli/test/lean-toolchain.test.ts` (a local variable, and strings the seam gate is tested against); no source file matches (report §7).
  - Glossary: 4 rows, in alphabetical position
  - `pnpm check` exits 0: deferred to §9 step 5 (exit task: reviewer, solo)
  - `node .tasks/tracker.mjs` → exit 0 on the rebased branch before this commit; C07.1 to C07.16 `closed` in `.tasks/TRACKER.md` §5. Since this commit flips the status, it exits 1 on the branch with only "TRACKER.md is stale" (by design, §2); re-run it on the merge result after `--write`
- Main results:
  - `node scripts/check-lean-seam.mjs` → 0; 12 violations of L1 to L5 (9 scratch files, 3 old scripts) → exit 1 each; the allowed L5 import → 0
  - the three CLI probes → exit 2 each with the expected message; T-P2-58's reproduction passes
  - `node scripts/lean-scenarios.mjs --check` → 0, 12 scenarios; steps 81, 82, 85 → 0
  - vitest: `pipeline` with `TSL_LAKE=/nonexistent` → 60 passed; the 6 files of report §6 → 249 passed; `verify.test.ts` → 42 passed
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-PIPE-EXIT` → 0; `tests/check-plan.test.ts` → 222 passed. The diff touches no package, `spec/` or `scripts/` file.
- Tree before this commit: 71196f1d9; base a3f36ebc2. Regenerated artifacts: none. Mutations: none to run (no code changed); the red proofs above stand for them. Flakes: none.
- Deviations: D-07 §Verification (not in step 2) expects every test that fails without Lean to name the missing toolchain; one test of `verify.test.ts` fails without naming it (report §5).
- Open: none.

### 2026-12-22T14:05Z · wf126-rev-T-PIPE-EXIT · review → done (approved, solo: epic exit)
- Diff: 3 paths, all inside `touches` on `main`; no code changed; tracker diff empty. The report and the glossary rows were compared with the code.
- **Ruling on the deletion check: accepted.** The `rg` prints 5 lines, all in `packages/cli/test/lean-toolchain.test.ts`: a local `lakePath` in a `resolveLake` test (71, 74) and spellings the seam gate must reject (354, 391, 412). The deleted code is gone and no source file matches.
- **D-07 §Verification gap: confirmed, not blocking.** With `TSL_LAKE=/nonexistent`, 9 of 42 tests of `verify.test.ts` fail; "an ill-typed project is refused" fails on its empty stdout without naming the toolchain. `verify` itself prints the missing-toolchain message (probe below), so only the test's failure text falls short. No task filed.
- Exit checks re-run (worktree at base a3f36ebc2):
  - `check-lean-seam` → 0 (2147 files, 1 exemption: `src/`); L1 (both patterns) and L2 `rg` → no match; `check-extract-callers` → 0; `extractProgram` in `cli/src` → one comment
  - probes: `TSL_LAKE=/nonexistent` verify, ill-typed analyze, fake lake 9.9.9 → exit 2 each with the expected message, no report written
  - `pipeline.test.ts` with `TSL_LAKE=/nonexistent` → 60 passed; the 6 files of report §6 → 249 passed; `verify.test.ts` → 42 passed (T-P2-58's reproduction included)
  - `lean-scenarios --check` → 0 (12 equal); steps 81, 82, 85 → 0; `verify.ts` 952 lines; one lakefile reader; C07.1 to C07.16 and C08.2 `closed`
- Independent mutations, all caught except the last, all reverted:
  - 8 scratch violations of L1 to L5 → exit 1 each (the allowed L5 import → 0); the 3 scripts from before T-PIPE-12 → exit 1 each
  - `extractProgram` imported in `commands/analyze.ts` → the structural test of `pipeline.test.ts` and step 85 fail
  - a recorded diagnostic of `sorry-proof` changed → `lean-scenarios --check` exits 1, naming the call and field
  - the free-text `description` of a scenario changed → passes, as designed (only `calls` are derived)
- Cheap gates: `typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff` → 0; `tests/check-plan.test.ts` → 0
- Rebased onto c99ea4d7b (T-P6-77 merged meanwhile); seam gate, extract-callers, L1 and deletion `rg`, `check-plan` repeated there: same results. R4: no regenerated artifact listed.
- Full gate, once, on the rebased tree: `TSL_CHECK_PROFILE=ci pnpm check` → exit 0, "all steps passed"; vitest 17419 passed, 3 failed, the known `evaluate-decision.differential` tests. Skipped by the profile: step 68 and 6 test files (D-21).
- `node .tasks/tracker.mjs`: only "TRACKER.md is stale" on the branch; re-run on the merge result after `--write`.
- baseline-only: yes
