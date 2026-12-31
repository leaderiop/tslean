---
id: T-P6-745
title: "The small Lean terms of the tests have a file of their own, so a change of the value printer ends 104 records less"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: "2026-12-30T22:33Z"
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/translate/test/**"
  - "packages/cli/test/cross-module-ref.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-745 — The small Lean terms have a file of their own

> **Filed 2026-12-30T22:33Z under PROTOCOL §16** (O7) on the coordinator's order. Found by a92d7a85af4dcdf1b.

## Goal
A test that writes only numbers, strings and the like as Lean terms does not depend on the printer of typed values.

## Why
`packages/translate/test/support/value-printer.ts` is an input of 254 test files, and eight commits on main have changed it since 27 December. Each ends all 254 records. 104 of these files take only the small terms, and reach the printer in no other way. Their records hold 650 s of runs. Four of the eight changes left the small terms as they were, among them the last two.

The split is clean: `NotOfItsType`, `inWords`, `numberTerm`, `stringTerm`, `scalarTerm`, `optionTerm`, `pairTerm` and `unknownTerm` use each other, no type of TSIR and nothing of the printer. The printer uses them. Since T-P6-680 `numberTerm` also uses `leanNumLiteral` of `packages/translate/src/print.ts`, which each of the 104 reads anyway.

## Scope
1. These eight move, unchanged, to `support/scalar-terms.ts`. The printer imports them from there and does not export them again.
2. Every file that takes one of them takes it from there, also one that needs the printer too.

## When
It ends all 254 records once. So it lands beside T-P6-722, which ends 279 of the 280 records that read the printer anyway (coordinator and landing place 1).

## Acceptance criteria
- [x] The text of the eight is the same as before, compared by a script; there is no second one of any of them
- [x] 104 test files no longer read the printer
- [x] A test is red when `scalar-terms.ts` imports anything but the translator's writer of a number
- [x] `node scripts/check-test-types.mjs` and the guard of the printer are green; all files that take a term have run
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log

### 2026-12-30T23:14Z · obj-O7-rev-421 · claimed → review
- **Done:** the eight small terms are in `packages/translate/test/support/scalar-terms.ts`, with the text that main had (compared by script). 158 files that were there take them from the new file: 104 of these no longer read the printer, 54 need both. The printer hands none on.
- **One import is left in the new file:** `leanNumLiteral` of the translator, which `numberTerm` uses since T-P6-680. The records of all 104 name `packages/translate/src/print.ts` anyway.
- **The row** in `value-printer-guard.test.ts` reads the syntax, so it also sees an import over several lines, `export … from`, `import(…)` and `require(…)` (reviewer's point).
- **Runs on 7a150199d, on main:** all 158 files with a term, 1290 tests, green (241 s, four at a time, in a plain vitest, so without new records). The guard and the test of the printer with records, 78 tests. `check-gate-readers`: ok, 1071 of 1227 test files have a record that counts. Lean is built. Green too: static-steps, guards, source-readers, source-rows, test-lists, documents, plan-state.
- **After that:** rebased onto 21874295f, which has T-P6-742, without a conflict. Its new test `generator-capture.test.ts` takes `numberTerm` from the new file. The types of all tests are clean there.
- **What it would have saved:** four of the eight changes of the printer since 27 December left the small terms alone.

### 2026-12-30T23:52Z · obj-O1-rev-430 · review → done (head 66eef9631)
  - **Did:** read the whole change and approved it. On this head I compared the declarations of `scalar-terms.ts` with the printer of cde557f1e by script, and looked for imports of a small term that still name the printer.
  - **Acceptance:** the first four criteria are met. "`pnpm check` exits 0" is unticked again, since nobody has run it. Whole suites: in the gate.
  - **Tree:** 66eef9631 on cde557f1e, own worktree. Range-diff to dbadcd836, the head I had read, shows four equal commits.
  - **Probes:** none planted.
  - **Commands:** on 66eef9631, by me: the comparison of the declarations with their comments: the eight are the same, none is left in the printer, and its other 15 are unchanged; no file takes a small term from the printer; `check-test-types.mjs` ok; value-printer-guard, value-printer and generator-capture, 79 tests, exit 0.
  - **By the author, not repeated by me:** plan-state, static-steps and source-readers on 66eef9631; the Lean build on dbadcd836; all 158 files that take a term, 1290 tests, on 7a150199d, before two rebases with equal commits.
  - **Not run by me:** the 158 files; the whole suites; `pnpm check`.
  - **Limits:** landing it ends the records of all files that read the printer, once; so it lands with T-P6-722.
  - **Recordings, regenerated artifacts, flakes, baseline-only:** none.
  - **Valid for:** 66eef9631, and each rebase of it whose range-diff shows only equal commits.

### 2026-12-31T01:08Z · obj-landing-1 · done → done (the join with T-P6-683, T-P6-704 and T-P6-722)
  - **Did:** two changes on the join, since its commits are not all equal to the reviewed ones. `numberTerm` in `scalar-terms.ts` has T-P6-683's condition that writes -0 apart from 0; T-P6-683 had changed it in the printer. `runs-as-node.ts` and `throw-free-given.ts` take their terms from the new file.
  - **Commands:** check-test-types on 433b46806: ok.
  - **Review of the join:** obj-O1-rev-430 agrees with both on 433b46806, and his `done` holds for it. By him: the range-diff to 74dda0280 (the last four commits are equal), `numberTerm` letter for letter as in T-P6-683, value-printer-guard and value-printer with 78 tests green. The types of the tests are by obj-landing-1, not repeated by him. If the join changes `scalar-terms.ts` or `value-printer.ts` again, he reads it once more.
  - **Left over, from T-P6-683:** the comment at the head of `value-printer.ts` still says that `-0` and `0` have one term.
