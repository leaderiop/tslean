---
id: T-P6-309
title: "The 27 unsound TypeScript programs with 387 variants, and every S1 to S13 program, are a permanent test"
phase: P6
lane: evidence
status: review
owner: wf194-impl-T-P6-309
claimed_at: 2026-12-26T12:31Z
size: L
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/translate/test/unsound-programs.test.ts"
  - "packages/translate/test/fixtures/unsound-programs/**"
  - "scripts/check-steps/89-unsound-programs.mjs"
  - "packages/translate/test/support/unsound-programs.ts"
  - "packages/translate/test/name-capture.test.ts"
  - "tests/step-record.test.ts"
  - "fixtures/README.md"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-416
---

# T-P6-309 — The 27 unsound TypeScript programs with 387 variants, and every S1 to S13 program, are a permanent test

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Each program is refused, faults, or gives Node's value, on every commit.

## Why
The false results of the study sit beside the classic unsound programs, not in them, and four of them appear only when other functions are added to the module (S2). Programs 9, 12, 13, 14, 15, 20 and 21 are safe today only because a feature is refused: each opens in the task that builds the feature, and that task turns the row on.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.11 and appendix A
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected


## Instructions
1. Take the programs from the study's file 7 and appendix A (samples: `~/.local/state/tslean-drafts/coverage-study/` and `~/.local/state/tslean-drafts/false/`); commit them as fixtures with provenance.
2. Run each function alone and in one module with the others: the outcome must be the same.
3. The verdict is computed from Node's output and the evaluated Lean term. A program whose task is still open is listed with that task id as an expected failure; the list must be empty for the soundness gate, and an entry that passes makes the test fail until it is removed.
4. Batch the Lean runs, so that the step stays within a minute or two.

## Acceptance criteria
- [ ] a program that is changed to give a wrong value makes the step fail
- [ ] the expected-failure list names only open tasks
- [ ] `npx vitest run packages/translate/test/unsound-programs.test.ts` → exit 0, red before the change
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T14:20Z · wf194-impl-T-P6-309 · in-progress → review
- Did: `packages/translate/test/fixtures/unsound-programs/` (the 27 programs of the study's file 7 with their variants, its variants of S1 to S13, and the programs of appendix A and of T-P6-308; `outside/callers.ts`, 57 calls as code outside the project may make them; `expected-failures.json`); the harness `packages/translate/test/support/unsound-programs.ts`; the test `packages/translate/test/unsound-programs.test.ts` (in `SPAWNING_TESTS`); the check step `scripts/check-steps/89-unsound-programs.mjs`; merge-gate 56 in `spec/process/definitions-of-done.md`; `spec/README.md` (CCR-EL-416); `fixtures/README.md`. No source of a package changes, so no accepted program is lost and none is gained.
- How it judges: each exported function is translated in its module with the others and alone, in a module with only the statements it needs, and evaluated in one Lean process each. Right is: refused, a fault of the model, or Node's outcome, and the same outcome alone and together. A program that reaches an external has no value in Lean; the suite replaces the `opaque` constants of the text by definitions that answer from a set of choices, and the program is right when some choice gives Node's outcome. Where none does, the search says "false statement": it can be wrong only on the loud side. An accepted exported function that nothing runs fails the test.
- Acceptance: `npx vitest run packages/translate/test/unsound-programs.test.ts` exit 0, 15 passed (with an empty list, on the base commit: exit 1, 110 wrong programs). `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 89-unsound-programs` exit 0, 118 s at load 78. `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan` (and `--touches-diff T-P6-309`), the three spec checks, step 11-dod-table: exit 0. `npx vitest run tests/vitest-projects.test.ts tests/test-tree-purity.test.ts tests/check-dod-table.test.ts` exit 0, 51 passed. `pnpm check`: deferred to the sentinel (§9.2).
- Tree: rebased on 2867e5683.
- Baseline-only: no
- Probes: 16 hand mutants, 16 killed (judge: wrong value, open, open with a fault, rejected, throw; list: passing, unlisted, closed task; excuse; alone dropped, alone compared, data with its writers; a caller removed, a caller ill-typed; step exit code; the fix of T-P6-300 undone in `receiver-mutation.ts`, which turns its 13 programs red). One of them (a value equal to the thrown one) survived first and has its row now. Undoing only the second commit of T-P6-300 (`1e16155b6`) changes no program here: it widened what is accepted.
- Regenerated artifacts: unchanged (no input changed).
- Flakes: none
- Evidence: the branch
- Deviations: none
- Open: 97 programs are wrong today, each under its open task: T-P6-293 (20), T-P6-297 (8), T-P6-298 (1), T-P6-301 (12), T-P6-302 (29), T-P6-303 (11), T-P6-308 (3), T-P6-243 (12), T-P6-296 (1, Lean rejects it). No defect without a task was found.
- Next: **the implementer or the reviewer of each of these tasks takes its rows out of `expected-failures.json` in the same merge**: the test fails while a right program is listed, and while a closed task is. Their `touches` need that file. Measured on a throwaway merge of the branches of T-P6-293, T-P6-297 and T-P6-301 as they stood at 14:00Z: all 40 of their programs are right. The local branch `tmp-309-try` is that throwaway merge: `git branch -d` refuses it, and `-D` is not mine to use; it holds nothing to keep. A new program goes into `src/`, a declaration a line, and an accepted function with a parameter needs a call in `outside/callers.ts`.
