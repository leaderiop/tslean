---
id: T-P6-320
title: "TSL-C3 counts the code that runs, at level L3, and is not valid while a false statement is open (D-32)"
phase: P6
lane: evidence
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-31T12:22Z
size: M
priority: critical-path
depends_on: [T-P6-318, T-P6-317, T-P6-309, T-P6-310]
human_gate: null
touches:
  - "packages/cli/src/tsl-c3.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/corpus.ts"
  - "packages/front/src/class-members.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/tsir/src/goldens.ts"
  - "scripts/tsl-census-generality.mjs"
  - "scripts/lib/census-generality.mjs"
  - "scripts/lib/census-score.mjs"
  - "scripts/lib/open-false-statements.mjs"
  - "scripts/check-steps/88-census-generality-fresh.mjs"
  - "packages/cli/test/score-definition.test.ts"
  - "packages/cli/test/verify-project.test.ts"
  - "tests/census-generality.test.ts"
  - "tests/open-false-statements.test.ts"
  - ".plan/KPI-GATES.md"
  - "docs/cli.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-784.md"
  - ".reports/tsl/census/generality/**"
  - "fixtures/golden/tsir/manifest.json"
  - "packages/translate/test/recorded/**"
  - "scripts/lib/gate-rules.mjs"
  - ".plan/mutation-scope.json"
  - "vitest.config.ts"
  - "tests/mutation-scope.test.ts"
  - "tests/import-layers.test.ts"
  - "tests/translate-front-free-guard.test.ts"
  - "tests/worker-result.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-784
---

# T-P6-320 — TSL-C3 counts the code that runs, at level L3, and is not valid while a false statement is open (D-32)

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The census and `verify` print the new score, the old one beside it, and "not valid" while the unsound suite or the false-theorems suite has an expected failure, or a `critical-path` soundness task is open.

## Why
The present number can rise with no better verification and falls when classes start to work (525 rows become 787 or 1,867). See D-32.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 7.2 and 7.3
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/cli/src/tsl-c3.ts`

## Instructions
1. Rows: values and own class members (558 at 71744b2c2). Inherited copies and re-exports are no rows; types are reported beside the score.
2. A row counts at L3. L1, L2, L4, L5 and the H-15 score are printed beside it.
3. Print the rate per library, and the floors of D-32.
4. Regenerate the census and move the definition text of KPI-GATES to the new one in the same commit.

## Amendment, 2026-12-31T12:32Z (obj-O7-rev-421)
- The members of a refused class are in no file that `verify` or the census reads, so nobody could count 558 rows. The front end lists them (`class-members.ts`), and the manifest carries them (`classMembers`, CCR-EL-784).
- What the plan says is not in the committed census: a task filed on main would make the file stale. The command prints it, and the committed report never says "valid".
- `ts-lean verify` reads the list of the two suites and not the plan: every commit of the plan would make each kept answer of its tests worthless.
- `packages/front/src/lower/module.ts` is added to the touches (review, 2026-12-31; allowed by the coordinator): an instance of a generic function names that function in its outcome. T-P6-325 holds the file too: T-P6-320 lands first and T-P6-325 rebases.

## Acceptance criteria
- [x] on the tree of 71744b2c2 the denominator is 558 and the accepted-only numerator is 97, or the difference is explained row by row
- [x] adding a subclass to a fixture does not change the denominator by its inherited members
- [x] a red row in either suite makes the census print "not valid"
- [x] `npx vitest run packages/cli/test/score-definition.test.ts` → exit 0, red before the change
- [x] Hand-applied mutants of each changed rule are killed
- [x] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T16:55Z · obj-O7-rev-421 · in-progress → review
- Did: the front end lists the own members of each class and names the generic function of each instance (`class-members.ts`, `extract.ts`, `lower/module.ts`); the corpus manifest carries both (`classMembers`, `generics`). `tsl-c3.ts` has the score of D-32: one row per function, constant and own class member; a generic function is one row at its lowest instance; a function in a field is at L2 at most. `verify` and the census print what the score is worth before each number.
- The 558 rows of the study, row by row (same library sources): 296 values + 262 members of the 41 classes of zod. Minus 1: `Class.constructor` in `src/types.ts` of zod was counted as a value and as a member. Minus 2: `OK` in `src/helpers/parseUtil.ts` was three values (`OK__null`, `OK__str`, `OK__undef`) and is one function. This leaves 555, which is the committed census.
- The numerator 97 of the study is the number of values that Lean accepted (27 + 65 + 5), with no comparison with Node. By function it is probably 95, because the three `OK` instances are probably among them: this is inferred, since the old census lists no names. The score of today is 85 of 555 (15.32 %): std-semver 24/81, tempo 56/123, zod 5/351. 60 % is 333 of 555.
- Acceptance:
  - `npx vitest run packages/cli/test/score-definition.test.ts` then `exit 0`, 15 passed, on b0f913153. It could not pass before the change: it imports functions that the change adds.
  - `pnpm typecheck:packages` exit 0 and `node scripts/check-test-types.mjs` exit 0, on 9be8b23c9 (only generated files changed since).
  - on b0f913153: `check-plan.mjs --touches-diff T-P6-320` exit 0 (99 paths, all inside); `check-registries`, `check-links`, `check-ccr`, `check-front-hygiene` exit 0.
  - before the last rebase, on bd22a3223: census-generality 58, open-false-statements 3, verify-project 8, mono of the front end 10, all passed.
  - NOT run by me on this head: `record-tsir --check`, the goldens and the census with `--check`, static-steps, source-readers, gate-readers, spec-readers, and the suites, the unsound and false-theorems ones included. They are left to the hold of place 1 on b0f913153. The box of the two suites stays open until they are green there.
- Tree: 6aa1a714e36d7db983b8209a407aacac0b9d649f (b0f913153, before this entry); base 5d6147004.
- Baseline-only: no
- Probes: 20 hand mutants on bd22a3223, 20 killed, 0 survivors, green before and after.
- Regenerated artifacts: changed. Manifest +26 lines; 67 recordings differ from main, only by `instanceOf` and `classMembers`; census version 5 → 6 with `score`. The H-15 count does not differ from main (141/525). One value more than in the census of this branch before: `timeRegexSource` of zod, by T-P6-766.
- Flakes: none
- Evidence: `.reports/tsl/census/generality/`, commit b0f913153
- Deviations: 1. `generics` in the manifest and `instanceOf` in the outcome were not in the task (asked by the review; CCR-EL-784). 2. `lower/module.ts` in the touches (allowed by the coordinator). 3. The committed census says NOT KNOWN TO BE VALID and the command NOT VALID (T-P6-474), because the file does not depend on the plan. 4. `pnpm check` is deferred to the sentinel (PROTOCOL §9.2).
- Open: T-P6-327 makes instances by self-calls: whoever lands second makes the recordings of the new programs again. T-P6-325 rebases on `lower/module.ts`.
- Next: the reviewer sets `done` after the hold of place 1.

### 2026-12-31T16:55Z · obj-O7 · review → done (head 4966b1528)
- **Verdict:** approved. The merge waits for the hold: the box of the unsound and the false-theorems suite stays open here, because I did not run them on this head. If either is red, this `done` does not hold.
- **My four objections are met:** a generic function is one row at its lowest instance; a function in a field is at L2 at most; what the score is worth stands before each number; a test covers the printed lines.
- **The last two commits hold no code.** The seven commits before them are the ones that I read. In the 41 recordings of b0f913153, parsed and compared field by field, the only difference is `instanceOf`, added to 592 outcomes. The manifest gets the one generic function of the goldens.
- **The numbers add up:** 81 + 123 + 351 = 555 rows, 262 of them class members; 24 + 56 + 5 = 85 at L3 or above; the levels add up to 555. My own count of the rows with another parser, made before the generics were joined, agreed with the census of that time.
- **Run by me on b0f913153, each file alone, all green:** `score-definition` 15, `census-generality` 58, `census-generality-fresh` 4, `open-false-statements` 3, `worker-result` 22, `check-test-types.mjs` exit 0.
- **Not run by me:** the generators with `--check`, `static-steps`, the reader gates, the whole suites, the mutants of the author. They are in the hold or in the handoff. `pnpm check`: the sentinel (PROTOCOL §9.2).
- **Inferred, not measured:** "95 by function" for the 97 of the study, as the handoff says. No score depends on it.
- **Open:** the score is NOT VALID while T-P6-474 is open. That is what the task asks for.

### 2026-12-31T17:07Z · obj-O7 · the `done` holds for 1b5951d76
- The hold found `gate-readers` red on b9d373163: `verify` reads `expected-failures.json` since this task, and the row `features` of `gate-rules.mjs` did not name it. I had not run the reader gates. 1b5951d76 adds that one path, so the gate only runs more. The row of the census and step 88 name the file already.
- Run by me on 1b5951d76: `tests/gate-table.test.ts` 59, `tests/gate-readers.test.ts` 35, all green. `check-gate-readers.mjs --any` was run by the author, exit 0.
- The condition stays: `unsound-programs` and `false-theorems` green in the hold.

### 2026-12-31, the box of the two suites (landing 1)
Ticked as the review asked, once they were green in the landing (merged as 940d43841): `unsound-programs.test.ts` 26 tests, `false-theorems.test.ts` 11 tests, run at b0f913153, which differs from the merged code only in one line of `scripts/lib/gate-rules.mjs`. The check `outcomes`, what the front end refuses and accepts, was green in the hold too.
