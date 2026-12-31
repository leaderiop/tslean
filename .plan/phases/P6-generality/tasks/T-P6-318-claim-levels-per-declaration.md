---
id: T-P6-318
title: "The report gives each declaration a level from L0 to L5 and names every opaque built-in its result rests on"
phase: P6
lane: evidence
status: done
owner: obj-O9
claimed_at: 2026-12-31T08:12Z
size: M
priority: critical-path
depends_on: [T-P6-314]
human_gate: null
touches:
  - "packages/cli/src/levels.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/declaration-levels.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - "vitest.config.ts"
  - "scripts/lib/gate-rules.mjs"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-775.md"
  - "docs/cli.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-775
---

# T-P6-318 — The report gives each declaration a level from L0 to L5 and names every opaque built-in its result rests on

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A reader sees for each declaration: seen, partial, modelled, tested, safe or proved, and what stops the next level.

## Why
An external Lean knows nothing about and a modelled function look the same today (821 of 940 catalogue rows have no form). SPARK publishes five levels, each a separate claim.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.10
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/cli/src/claims.ts`
- `packages/cli/src/tsl-c3.ts`
- `packages/cli/src/commands/verify.ts`
- `packages/tsir/src/builtins/catalogue.ts`

## Instructions
1. L0 seen, with a reason for each refusal. L1 partial: a fault on reach or a hole. L2 modelled: no hole, and no answer that rests on an opaque built-in. L3 tested against Node with no difference. L4 proved never to fault for the stated inputs. L5 at least one theorem somebody asked for.
2. L2 needs the flow of opaque results: a function that calls an opaque built-in and returns something that depends on it is not L2. Name the built-in and the line.
3. A level is never read as a higher one: partial results are never in the score (decision D6).

## Acceptance criteria
- [x] each level has a fixture, and one where the next level fails
- [x] the 11 functions of std-semver and tempo that rest on opaque built-ins are not L2
- [x] `npx vitest run packages/cli/test/declaration-levels.test.ts` → exit 0, red before the change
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

### 2026-12-31T08:12Z · obj-O9 · claimed
- Branch `tsl/T-P6-318`, on main, on the coordinator's order. Nothing of it was on main or on a branch. First a count of the levels over the scored libraries, then `touches`.

### 2026-12-31T08:56Z · obj-O9 · claimed → review
- Did: `packages/cli/src/levels.ts`, one pure rule over the rows of a report. `verify` writes `level` (`reached`, `next`, `opaque`) in each row and `L0` to `L5` in the summary, prints both, and the validator judges each level again. EL-COMP-013 §2.4, `docs/cli.md`.
- Count first, over the three scored libraries (112 built functions and constants): 11 reach a built-in without a model (5 of std-semver, 6 of tempo), and each returns what depends on it. So the use of one is what counts (first slice), and following the flow of an answer would bring 0 declarations. With the census's comparison with Node, 86 would be at L3 or above and 30 of these at L4.
- Left out, and said in the spec: 1. A function that throws the answer of such a built-in away stays at L1. 2. A theorem that excludes the stops does not give L4. 3. A project has no comparison with Node in `verify`, so its highest level there is L2; `levelsOf` takes rows with another comparison, which T-P6-320 needs.
- One reading of the task to check: "no hole" (L2) means a built-in without a model. A place where the model stops on an input (`stops`) blocks L4 only, since the task counts inputs outside the model at L3. Read the other way, 54 values that agree with Node would fall to L1.
- The corpus: L0 7, L1 0, L2 28, L3 134, L4 37, L5 58, of 264 functions and constants. L1 has its fixture in the project of the test, the others in the corpus.
- Acceptance:
  - at 431562690: 10 test files that read a report, 902 of 902; PROTOCOL §7: `static-steps`, `source-readers`, `source-rows`, `guards`, `check-gate-readers --any --since 0`, `record-tsir --check` exit 0. No front change, so its three files were not run
  - at 89d7661a2, which adds the row of the test in `gate-rules.mjs`: `declaration-levels` (30) and `gate-table`, 88 of 88; `check-gate-readers` with a fresh record and `static-steps` exit 0
  - before the order of two printed lines was changed: `model-stops`, `module-isolation` and 9 more files that read a report, green
  - not run: the unsound suite and the false-theorems suite (their box is open). Nothing in the front end, the translator or a claim level changed
- Tree: 197d978db; on 8e4a807dd
- Baseline-only: no; `pnpm check` is the sentinel's
- Probes: 19 mutants by hand against `declaration-levels`, all killed: 18 at once, 1 after one more row
- Regenerated artifacts: `.reports/tsl/verify/report.json` and `corpus.report.digest.json`: the level of each row and the six counts, no claim changed. T-P6-716 and T-P6-766 write them too, so they are made again when the second of them lands
- Flakes: none
- Evidence: `packages/cli/test/declaration-levels.test.ts`
- Deviations: 1. The rule is a file of its own, `claims.ts`, `tsl-c3.ts` and the catalogue did not change. 2. CCR-EL-775: 318 is taken by T-P6-50
- Open: none
- Next: T-P6-320 counts at L3 with `levelsOf`

### 2026-12-31T09:27Z · obj-O9 · review: the fault and the two sentences
- The fault: `TsLean.JsVoid.of`, which hides a dropped value on purpose, counted as a built-in without a model, so `drop`, `plain` and `vals` of the review stood at L1. An opaque constant under `TsLean.` counts no more; it stays in `opaques`. By the name and not by the module that declares it: no generated library may have the root `TsLean` (`RESERVED_LEAN_ROOTS`), and the validator, which judges a level again, has only the report.
- None of the 11 functions of std-semver and tempo was among them: every opaque constant of these three reports is a built-in (`….External.…`). No level of the corpus moved, so the report and its digest are unchanged.
- Said as it holds: a declaration that reaches such a built-in has at least one entry, and one without a place can be missing beside one that has a place. L4 does not say that the function ends.
- Rows: the three functions through a real `verify` (L2, `opaque` empty), and four of the rule alone, one with a library named `TsLeanCorpus`.
- Acceptance at 68b995bab: `declaration-levels` (35) and `verify-project`, 43 of 43; PROTOCOL §7: `static-steps`, `source-readers`, `source-rows`, `guards`, `check-gate-readers --any --since 0`, `record-tsir --check` exit 0. 4 mutants by hand, all killed. Not run: the cli suite, the unsound suite and the false-theorems suite
- Open: none

### 2026-12-31T09:29Z · obj-O1-rev-262 · review → done
- **Approved:** aca1423a1; the code is 68b995bab.
- **Kind of change:** wide for cli (PROTOCOL §9.2): each row of `tsl-report/1` and its validator. **Open when I write this:** the whole suites of cli and drt, the unsound suite and the false-theorems suite on the joined head; the box of the last two stays open until then. The landing merges only when they are green. The verify report and its digest are made again after T-P6-766.
- **Read:** the source whole at 4499a94ec, then the repair by its diff.
- **The fault that I found, and its repair:** a function that drops a value stood at L1 because of `TsLean.JsVoid.of`. By me at aca1423a1, with a real `verify` of a project of my own: `drop`, `plain` and `vals` are L2; `dropFixed`, which reaches `JsVoid.of` and `toFixed`, stays at L1, as do three more that reach `toFixed` or `localeCompare`, directly or through another function.
- **By the name `TsLean.` and not by the module:** it holds. `leanRootProblem` refuses the root `TsLean`, the dot keeps `TsLeanProject` and `TsLeanCorpus` out, and a private name does not begin so and counts for L1, which is the careful side.
- **By the author, not repeated:** 43 of 43 at 68b995bab, the parts of §7, 23 mutants, the count over the three libraries.

### 2026-12-31, the box of the two suites (landing 1)
Ticked as the review asked, once they were green in the landing (merged as 2e04a3348): `unsound-programs.test.ts` 26 tests, `false-theorems.test.ts` 11 tests, run at 49444fcfa and reused by file at 1b6d254ec.
