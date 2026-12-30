---
id: T-P6-311
title: "Each assumption text has a counterexample test: the text must be false of the program that breaks the claim"
phase: P6
lane: evidence
status: done
owner: obj-O9
claimed_at: 2026-12-29T23:06Z
size: M
priority: critical-path
depends_on: [T-P6-302, T-P6-303, T-P6-640]
human_gate: null
touches:
  - "packages/cli/test/cast-assumption-report.test.ts"
  - "packages/cli/src/model-stops.ts"
  - "packages/cli/src/claims.ts"
  - "packages/front/src/external-reads.ts"
  - "packages/cli/test/assumption-texts.test.ts"
  - "packages/cli/test/fixtures/assumption-texts/**"
  - "spec/components/013-tsl-report.md"
  - "fixtures/README.md"
  - "spec/changes/CCR-EL-649.md"
  - "packages/cli/src/assumption-families.ts"
  - "packages/cli/test/model-stops.test.ts"
  - "packages/front/test/function-parameter-determinism.test.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/theorem-words.ts"
  - "packages/front/src/trust.ts"
  - "packages/front/src/lower/expr/assume-cast.ts"
  - "spec/components/007-ownership-tier1.md"
  - "vitest.config.ts"
  - "packages/translate/test/recorded/**"
  - "fixtures/golden/tsir/**"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
  - "packages/cli/test/golden/corpus.report.digest.json"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-649
---

# T-P6-311 — Each assumption text has a counterexample test: the text must be false of the program that breaks the claim

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
No theorem can be broken by a program of which every recorded assumption is true.

## Why
In S10 to S13 the recorded text is true of the counterexample, or nothing is recorded (S12), so it protects nobody. Pattern 4 of the study.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.1, patterns, and appendix H
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/cli/src/claims.ts`

## Instructions
1. List every assumption kind the report can print (realm.1 to realm.8, function-input, nonNull, casts, externals, …).
2. For each kind write one program where the assumption fails and the claim breaks, and state in the test why the text is false of it. A kind for which no such program exists is either useless or badly worded: fix it.
3. Correct the texts of rows 20, 21, 25 to 28 of appendix H.
4. A new kind with no counterexample row fails the test.
5. A function of a module whose loading can throw or fault answers today with NO assumption. Record one, with the place of the throw: that is a missing assumption, not a matter of display.
6. `a:function-input` excludes a function "that tells apart values the model holds as one". Its text names two fractions, the order of keys and two functions with the same body. Name the others too, each with its program: two symbols or two bigints typed `unknown` (`Unknown.other`), an own key that holds `undefined`, a field that the type does not declare. Check by a run whether a `Date` and a value of an unmodelled library type belong to them (found by the reviewer of T-P6-322; the text is in `packages/front/src/external-reads.ts`).

## Acceptance criteria
- [ ] the test enumerates the kinds from the code, not from a copied list
- [ ] a function of a module that throws while it loads has a recorded assumption, false of that module
- [ ] `npx vitest run packages/cli/test/assumption-texts.test.ts` → exit 0, red before the change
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

### 2026-12-29T23:06Z · obj-O9 · todo → in-progress
- Claimed although T-P6-640 is not `done`: the coordinator decided on 2026-12-30 that a task may be claimed when what it depends on has the reviewer's yes in content (a16a6959638695214 gave it for T-P6-640). This task cannot be `done` before T-P6-640.
- Branch `tsl/T-P6-311` stands on `tsl/T-P6-554`, which stands on `tsl/T-P6-640`.
- Instruction 5 counts as done by T-P6-640 (coordinator): a module that merely can throw while it loads gives no entry, because nobody gets its functions then. The rows with Node are in `packages/front/test/held-early.test.ts`, the reason is in EL-COMP-007 §9.
- `touches`: one table of the assumption families, read by the report check and by the test; the files that hold the texts; `spec/README.md` was wrong and is the CCR file now.

### 2026-12-30T01:06Z · obj-O9 · in-progress → review
- Head: 593cde2a1 on `tsl/T-P6-311`, four commits on T-P6-554's a84ff84f1. CCR-EL-649.
- **One table**, `packages/cli/src/assumption-families.ts`: every family of ids that a report can hold. The report reads from it to whom an entry belongs, and `validateReport` refuses an id of no family. `assumption-texts.test.ts` goes over the same table, so a family without a row, or without a reason why no program makes its text false, turns it red.
- **A row for each family**: a program for which the text is false and the claim breaks, with Node's answer, and why the text is false of it.
- **Texts that a program can break now**: `as`, `!` and `@ts-ignore` say what is assumed. For `@ts-ignore` the program is an import of a name that the other file does not export: Node loads nothing.
- **Texts that no program makes false are called what they are**: `any`, `as const` and the entry on numbers begin with "no assumption". For `any`, 15 uses that would need more of the value are all refused.
- **Instruction 6**: the text of `a:function-input` also names an own key that holds `undefined`, a field that the type does not declare, and two symbols, bigints, functions, dates or maps typed `unknown`, each with its program.
- **Instruction 5** counts as done by T-P6-640 (coordinator). Its criterion is met in that form: a module that always throws while it loads is refused, and one that merely can throw gives no entry, because nobody gets its functions.
- **Instruction 3**: rows 20, 21 and 25 to 28 of appendix H were checked; each had been corrected before (T-P6-293, T-P6-302, or a refusal).
- **Price**: 325 of 747 programs change against a84ff84f1; no outcome and no Lean text changes. In the 214 changed goldens and recordings every changed value is the text of a note (4,775), beside the hashes over them.
- **Mutants by hand**: 19, all killed: ten on the table and the check, nine on the texts.
- **Checks**: 1,836 of 1,837 tests in the touched files, `verify`, the panic sweep, `false-theorems` and `unsound-programs` at 40a4f9901. The red one, and a red `source-readers`, had two causes, repaired after it: the new test was missing in the list of tests that start programs, and a row of the table was named "Effect", which no core file may spell. At 593cde2a1 those three test files pass (68), and `source-readers` and `source-rows` are 0. `static-steps` and `guards` were 0 at 40a4f9901, not run again.
- **Found beside it, not repaired**: a second `const a` whose error is ignored ends in the internal error "names two declarations (T-P6-35)".
- Whole suites: in the gate. This task cannot be `done` before T-P6-640 is on main.

### 2026-12-30T13:01Z · obj-O9 · note, the head on the next round
- Head: 8e5efdac6 on the joined round of landing place 1, 75fa45da2, which is put onto main again before it lands. The four source commits are "=" in the range-diff. The goldens, 208 recordings, the DRT record, the verify report and its digest are made again in one commit at the end.
- **Correction of the entry above**: only `any` and `as const` begin with "no assumption". The entry on numbers is an assumption: an equality that is proven of two numbers is read as one of what the model holds. Two different fractions are one there, and so are 0 and -0. Two rows of `assumption-texts.test.ts` show it. T-P6-680 changes this for fractions, and whichever of the two tasks lands second edits the words.
- **Checks at 8e5efdac6**: 1,861 tests pass (the touched files, `verify`, the panic sweep, `false-theorems`, `unsound-programs`); `source-readers`, `source-rows`, `static-steps`, `guards` and the readers of the gate 0.
- The whole front suite runs once on the head after the landing. Whole suites: in the gate.

### 2026-12-30T16:27Z · obj-O1-rev-262 · review → done
- **Did:** approved. I read the change before; since then the source has the two assumptions of T-P6-521 as rows of the table and of the test, and is else the same text on another base.
- **Generated files, each changed value compared with the commit before:** the goldens differ in 39 notes; the DRT record in 8 hashes; the verify report in 92 statements and 8 hashes; its digest in the size and the hash. The recordings differ in notes, content hashes and six entries of the two assumptions of T-P6-521. No verdict, status or count differs.
- **Open, by the note of 13:01Z:** the whole front suite runs once on the head after the landing.
- **Run by me on 3a7825b6b, the top of T-P6-311, 556, 679 and 682, for all four:** their eight touched test files, `recorded-tsir`, `record-tsir` and `recorded-tsir-shares`, 445 of 445; `static-steps`, `guards`, `source-readers`, `source-rows`: 0.
- **Not run by me:** `pnpm check`, `record-tsir --check`. Whole suites: in the gate.
- **It is built on T-P6-371, 663 and 672,** and lands with them or after them. The generated files are checked again on the joined head.
- **Valid for:** f4a95fe52, and a move of it whose range-diff shows only "=" outside of generated files.

**Landing, 2026-12-30 (place 2):** four recordings in `packages/translate/test/recorded/` are made again on the join of the round: three have the new text of the notes of this task, and one that no program asks for any more is gone. Generated files alone; the reviewed sources are the same.

### 2026-12-30T20:00Z · obj-O9 · note after the landing
- The whole front suite ran once on the landed head e4d40b828: 366 files and 21613 tests, all green, 2086 s with 4 workers in the slow slice. That was the open point of this task.
