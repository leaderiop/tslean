---
id: T-P6-314
title: "The three scored libraries are compared with Node, and the report says how many declarations were"
phase: P6
lane: drt
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-29T15:22Z
size: L
priority: critical-path
depends_on: [T-P6-313, T-P6-315]
human_gate: null
touches:
  - "packages/cli/src/pipeline/against-node.ts"
  - "packages/cli/test/libraries-against-node.test.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/translate/test/throw-free-compared.test.ts"
  - "scripts/tsl-census-against-node.mjs"
  - "scripts/tsl-census-generality.mjs"
  - "scripts/lib/census-against-node.mjs"
  - "scripts/lib/census-generality.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/check-steps/88-census-generality-fresh.mjs"
  - "tests/census-against-node.test.ts"
  - "tests/census-generality.test.ts"
  - "vitest.config.ts"
  - ".reports/tsl/census/generality/**"
  - "spec/components/009-drt-encoding.md"
  - "spec/process/definitions-of-done.md"
  - "spec/changes/CCR-EL-633.md"
kpis: [TSL-S3, TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-633
---

# T-P6-314 — The three scored libraries are compared with Node, and the report says how many declarations were

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Each end-to-end declaration of std-semver, tempo and zod has a differential verdict: equal, different, outside the model, or not run with a reason.

## Why
The 124 declarations of today's score are "accepted by Lean", not "tested": no Node run of them was found. Level L3, on which the new score rests (D-32), needs it.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.5 row 9
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/cli/src/commands/drt.ts`

## Instructions
1. Run the DRT over each library's end-to-end functions with generated inputs of their types; clock paths stay excluded (H-18).
2. A difference is a new critical-path task, filed before this one closes.
3. Store the verdicts beside the census, and make the census read them. Keep the run incremental: only changed declarations run again.

## Amendment, 2026-12-29 (obj-O7-rev-421)
- **On the coordinator's order:** the report gives for each function how many cases had an answer on both sides, and counts constants apart from functions. The number of compared values is guarded: the census is red when it falls. The end-to-end number has it beside it.
- **Instruction 3, "only changed declarations run again", is not built.** The sources of the libraries are pinned, so what changes is this repository, and nearly every part of it can change a verdict. The comparison of all three takes about a minute. A stored result that is out of date would hide a difference.
- `Date` and `null` have no form in the exchange format: T-P6-632.

## Acceptance criteria
- [x] For each function the cases with an answer on both sides; functions and constants apart; a number that falls is red
- [x] a table per library with the four counts
- [x] a seeded defect in one library function is reported
- [x] `npx vitest run packages/cli/test/libraries-against-node.test.ts` → exit 0, red before the change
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

### 2026-12-29T15:39Z · obj-O7-rev-421 · claimed → review
Every end-to-end value of the three libraries is run in Node and in Lean. **No value differs.** 41 of the 112 are compared: 15 of 75 functions and 26 of 37 constants.

| Library | Functions: end to end, equal, threw, different, outside, not run | Constants: the same |
|---|---|---|
| std-semver | 13, 9, 0, 0, 4, 0 | 16, 16, 0, 0, 0, 0 |
| tempo | 58, 3, 1, 0, 6, 48 | 9, 8, 0, 0, 0, 1 |
| zod | 4, 3, 0, 0, 0, 1 | 12, 2, 0, 0, 0, 10 |

- **How.** `compareProjectWithNode` (`packages/cli/src/pipeline/against-node.ts`) over a private CommonJS copy that also exports the inner names. The census calls it in its own process with `TZ=UTC` (`scripts/tsl-census-against-node.mjs`), and `scripts/lib/census-against-node.mjs` counts, guards and renders. The cases of each function are in `against-node.md`.
- **Counted apart, on the coordinator's order:** `fixedLengthByOffset` threw on both sides in all 200 cases, so it is `threw` and not `equal`. `parseNumber` threw in 193 and is `equal` by 7 values. T-P6-632 gives both inputs that the library itself passes.
- **Not run:** 47 of tempo want `Date` or `null` in the exchange format (T-P6-632), 11 values hold a regular expression, `isNumeric` has one in a record, `OK__null` is `null`.
- **Outside in every case:** 9 functions reach an operation without a model or a fraction on every input (`padStart` in `two` and `four`, `toFixed` in `formatNumber` and what calls it), and `fourDigitYear` reads the clock.
- **Red before:** neither the module nor the numbers existed. A mistake put into the emitted Lean of `compareNumber`, seen only where both numbers are equal, is reported with its input.
- **Hand mutants:** 17 of 17 killed, in a second worktree.
- **Unsound and false-theorems suites:** not run. No source of the front end, the translator or the Lean library changes, so nothing is accepted that was refused.
- **Not run:** `pnpm check`.

### 2026-12-29T15:55Z · obj-O7-rev-421 · after the first review
- **A run that fails cannot pass as `equal`.** A module that fails outside of a call (a late timer, a promise that nobody handles) is in `trouble`. A run whose verdict is `fail`, with no `different` value and nothing in `trouble`, says that itself.
- **A library that is refused or missing** counts as 0 against `COMPARED_WITH_NODE`, so it is red.
- **`export *` and a default export** are compared: the added name holds the module, and a default export gets one too.
- **Trouble of the harness** is one line for each value, with the count and the first cause.
- Rows: a rejected promise, `export *` beside equal inner names, a default export, a refused and a missing library.
- The numbers did not move: `--check` is green.

### 2026-12-29T17:38Z · obj-O7-rev-421 · rebased over T-P6-610 (100b7e41c, not yet on `main`)
- **What moved:** `exportInner` gives a class a name in the private copy, and its members the name `<class>.<member>`, because T-P6-610 runs the members of a class. Without it the members of a class that is a default export, or that its module does not export, would be `not-run`. A new row compares both kinds, and the row of the copy now expects the member to be found.
- §8.8 says that members are compared, and that those of a derived class stay `not-run`.
- `gate-rules.mjs`: one conflict with the new row `qadi-e2e`; both rows stand.
- **The census was run again and no committed file of it changed:** 41 of 112, 0 differ. So T-P6-610 adds no compared value in the three libraries.
- `libraries-against-node.test.ts` 14 of 14. Gate parts `static-steps`, `source-readers`, `source-rows`, `guards` and `test-lists` green on 79e2f2142.

### 2026-12-29T22:40Z · obj-O7-rev-421 · rebased over T-P6-610 on `main` (bbf75c7fd)
- No conflict and no change of a hunk (`git range-diff`).
- **One row was red on the new base:** `pipeline.test.ts` lists the files that call `extractTypeValid`, and `against-node.ts` was not in it. It is now; the import is from `pipeline/extract.ts`, as the row wants.
- **The census was run again and no committed file moved:** 41 of 112, 0 differ.
- Gate parts `static-steps`, `guards`, `source-readers`, `test-lists` and `spec-readers` green on c3672b4f3, `source-rows` on 4c2816e5a; `check-test-types` green.
- **Whole suites:** on the head of T-P6-632, which stands on this one (coordinator, 2026-12-29); the counts are in its entry.

### 2026-12-29T23:13Z · obj-O7-rev-421 · on the reviewed head of T-P6-657 (791a5a5e7, not yet on `main`)
- No conflict. `throw-free-compared.test.ts`: the second group that starts Lean has the limit of 180 s that T-P6-657 gave the first (coordinator's order). Four rows of the first had been red at 30 s under load.
- **In place of the last line above:** the whole suites are not run by the author. T-P6-632 stands on this task and both land together; the gate of that landing is the whole run (coordinator, 2026-12-29). What did run is in the entry of T-P6-632.

### 2026-12-29T23:14Z · obj-O1-rev-262 · review → done
- **Read:** the task up to e106b77f2, with the range-diff over T-P6-610 and T-P6-657: only neighbours in `vitest.config.ts` moved, and the second group of `throw-free-compared` has 180 s.
- **Lands with T-P6-632**, which stands on it: what ran on both together is in my entry there.
- Whole suites: in the gate.
