---
id: T-P6-178
title: "The `in` operator on records with no tag (tempo's `styleParts`)"
phase: P6
lane: front
status: done
owner: wf169-impl-T-P6-178
claimed_at: 2026-12-25T08:24Z
size: M
priority: normal
depends_on: [T-P6-160]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/untagged-record-union.test.ts"
  - "packages/front/test/fixtures/untagged-record-union/input.ts"
  - "packages/front/test/untagged-presence-test.test.ts"
  - "packages/front/test/fixtures/untagged-presence-test/**"
  - "packages/translate/test/untagged-presence-test.test.ts"
  - "packages/translate/test/fixtures/untagged-presence-test/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/009-discriminated-unions.md"
  - "fixtures/README.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-394
---

# T-P6-178 — `in` on records with no tag

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf159-impl-T-P6-160` (instruction 3 of T-P6-160: does the `in` operator belong there or in a task of its own).

## Goal
`"date" in x`, where `x` is typed as records with no tag, is the presence of the field in the open record of T-P6-160, and a read the test narrows (`x.date`) is the field's value.

## Why
T-P6-160 maps the union and refuses every read of a field some member leaves out, so the program's own way to read one is `TSL-E201`. In tempo it is the first refusal of `getOffsetFormat` and `styleParts`. No function is extracted by this alone: `styleParts` also assigns `options.dateStyle` (`TSL-E215`) and builds an `Intl.DateTimeFormat` (`TSL-E205`). Measure both functions again before the claim.

## Read first
- `mapUntaggedRecords` in `packages/front/src/types/map-type.ts`; `undeclaredField` and `narrowedOpenRecord` in `packages/front/src/ownership/exact.ts`; EL-COMP-007 §6, *Records with no tag*; the `in` of an `unknown` local in `packages/front/src/lower/expr.ts` (T-P0-76)

## Instructions
1. A value typed `{ time: S }` may hold a `date` of any type: `"date" in x` is then `true` in Node, and the checker's narrowing gives `x.date` the type `S`. Decide what covers it: a flow into the union is refused unless exact (T-P6-160), so what is left is the program's boundary, a located reliance at the test. State the assumption, or refuse.
2. Take the narrowed read as the present field (a wrong narrowing is a model failure), and the `else` branch too: the checker narrows it to the members that do not require the field.
3. An assignment narrows as well (`const x: StyleObj = { date: "full" }`, then `x.date` or `f(x)`), refused `TSL-E305` today. The same reading of a narrowed place may admit it.
4. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/untagged-presence-test.test.ts packages/translate/test/untagged-presence-test.test.ts` → exit 0: Node-vs-Lean rows for the test and the narrowed read in both branches, and a use that stays refused
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the regenerated census
- [x] Hand-applied mutants of the new rule are killed
- [x] `pnpm check` exits 0 — deferred to the sentinel (§9.2)

## Out of scope
- `in` on any other record; `TSL-E215`, `TSL-E205`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T09:16Z · wf169-impl-T-P6-178 · in-progress → review
- Did:
  - `packages/front/src/lower/expr.ts`: `lowerInOfUntagged` lowers `"f" in x`, for a constant `f` that some members require, some leave out and none declares optional, to `x.f !== undefined` on the open record. `atOpenRecord` gives the receiver of a narrowed read `x.f` / `x["f"]` the open record its place is declared at, so the read is the present field, which the translator already unwraps (`getDM`, a model failure when absent). `wholeAtOpenRecord` does the same for the whole value where the context asks for the union itself (`f(x)`).
  - `packages/front/src/ownership/exact.ts`: `undeclaredRead` refuses only a read typed absent-or-present that is no comparison with `undefined`. The test and the present read each record a located `a:realm.6` reliance, unless the receiver is exact.
  - No translator source, TSIR format, golden or corpus change.
  - Spec (CCR-EL-394): EL-COMP-007 1.44 §6 *The presence test*, EL-COMP-018 1.10, EL-COMP-008 1.118, EL-COMP-016 1.31, README 1.399.
- Instruction 1: a located reliance at the test and at each read: a value typed as a member that does not declare the field holds no property of that name, own or inherited. Verified code makes no such value (its flows into the union must be exact, rows `wide`, `wider`). An exact receiver needs no reliance (`builtHere`).
- Instruction 2: both branches (`either`, `numbers`, `inElse`). `either({})` is a model failure in Lean, a row of its own.
- Instruction 3: `x.d` and `f(x)` after an assignment (`assigned`, `passed`, `returned`, `constantPassed`).
- Measured: tempo's `getOffsetFormat` is extracted, translated and typechecked. `styleParts` now stops at `TSL-E205`, `new Intl.DateTimeFormat`. TSL-C3 123/525 (23.43 %) → 124/525 (23.62 %). The task expected no function.
- Acceptance:
  - `npx vitest run packages/front/test/untagged-presence-test.test.ts packages/translate/test/untagged-presence-test.test.ts` → exit 0, within the 51-file run below.
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0.
  - Mutants: below.
  - `pnpm check` exits 0: NOT run, deferred to the sentinel (§9.2). Unticked.
- Affected tests, final tree, base b8c81461f: the 48 front and translate files that name `TSL-E201`, `TSL-E305` or `untagged` (the other `*panic*` files left out), `lower-panic`, `tests/vitest-projects`, `tests/check-plan` → exit 0, 51 files, 3031 passed. Before the rebase over T-P6-195 and T-P6-199, on the same source but for one comment: 59 files with every `lower-panic*` file and `scale-sweep` → exit 0, 3794 passed.
- Cheap gates and steps, final tree, each → exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-178`, `check-registries`, `check-links`, `check-ccr`, `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check`, `drt-mutation --check-fresh`; steps `71-census-freshness`, `71-tsir-determinism`, `73-assumptions`, `88-census-generality-fresh`, `89-generality-proofs`.
- Tree: 99e3f9be878126548dac9daed5e0418c669a5f78 (base b8c81461f); since then only this entry.
- Baseline-only: n/a (no full check, §9.2).
- Probes: hand-applied mutants against the two test files and `untagged-record-union` (front), with `TSL_LEAN_PROBE=skip`, so a kill is the extraction's or the row list's, before Lean. First pass 43: 32 killed, 11 survived. Then:
  - four guards were redundant or too strict and are gone: the receiver kinds of `atOpenRecord` and the three `?.` conditions (a `?.` on a present receiver is now read: `chainOfPresent`, `chained`);
  - five got rows and are killed: parentheses → `inParens`; an option receiver → `chainOfAbsent`; the payload of a required field → `nilRead`; no declaring member → `genericIn`; any library constant taken for `undefined` → `compared`;
  - two are equivalent: `open.id === record.id` in `wholeAtOpenRecord` (the type returned is the same) and `typeof name !== "string"` in `lowerInOfUntagged` (a number or a reason equals no field name; the test is for the type checker).
  - The first pass ran before the four removals; the seven mutants of the second pass (the five, the `?.` place, the type of the read) after them, 7 of 7 killed.
- Regenerated artifacts: the generality census only.
- Hubs: hub `packages/front/src/lower/expr.ts`: conflict with T-P6-185 (`git merge-tree --write-tree --name-only tsl/T-P6-185-literal-at-a-record HEAD`; also the generality census, `spec/README.md`, EL-COMP-008). Whichever lands second resolves it (§8.1 rule 4). `packages/translate/src/expr.ts` is not touched.
- Flakes: none.
- Evidence: this branch.
- Deviations:
  1. The assignment named reviewer findings and an existing worktree. The task was `todo` with neither, so it was a new claim (9f41329a8).
  2. **The claim broke §3 rule 4 for about a minute.** T-P6-195 (spec 007) and T-P6-199 (`packages/translate/src/expr.ts`, then a third holder) were claimed between the overlap check and the claim, and the script did not check again under the lock. f5cb9f6dc dropped both paths before any edit. Spec 007 was taken back (b8c81461f) after T-P6-195 merged; the translator file was never needed.
  3. Ten rows of `untagged-record-union.test.ts` (T-P6-160) that were `TSL-E305` or `TSL-E201` are now extracted, and the test says so.
  4. A generic body's `t.f !== undefined`, and a present read of `t.f` in it, are admitted too, with the same reliances: TSIR does not tell them from the `in` form. `t.f ?? d` stays `TSL-E305`.
  5. Still refused: `in` at a type parameter (`TSL-E201`); a narrowed element (`xs[0].date`), a destructuring of a narrowed value, and the narrowed value at a member's own type (`TSL-E305`).
- Open: none.
- Next: review under §9.2: the whole suites of `packages/front` and `packages/translate`.

### 2026-12-25T09:29Z · wf169-rev-T-P6-178 · review → in-progress (changes requested)
- Reviewed: 40e965f1b, base b8c81461f (main had not moved). Full check: not run (§9.2). Pre-merge gate and cheap gates: not run, the outcome is no approval.
- Findings:
  - [x] **F1 (soundness, code).** `wholeAtOpenRecord` (`packages/front/src/lower/expr.ts`) also widens the operand of an object spread: the checker gives `x` in `{ ...x }` the contextual type of the literal, so the read is lowered at the open record, while the `spreadUpdate` keeps the narrowed type. No reader refuses the pair, and main refused it. Two results, both run in Node and in Lean:
    1. **A wrong value, silently.** With `type U = { a: number; t: number } | { b: number } | { c: number }`, `const isBC = (x: U): x is { b: number } | { c: number } => true`, `function make(): U { return { a: 1, t: 2 } }` and `const hasA = (x: U): boolean => "a" in x`: `function s1(): boolean { const x: U = make(); if (isBC(x)) { return hasA({ ...x }) } return false }` is `true` in Node and `false` in Lean. The emitted `({ x with } : Untagged B C)` drops `a` and `t`, and the conversion back writes `a := none`. The same for `{ ...(x) }`, `{ ...{ ...x } }` and `return { ...x }`. EL-COMP-007 §6 says that a wrong narrowing is a model failure, never a value.
    2. **Lean that does not typecheck, with a correct narrowing.** `function s7(): U { const x: U = { b: 1 }; return { ...x } }`, and `"date" in x ? { ...x } : x` returned at `StyleObj` for a local, an absent-or-not parameter and a field `h.f`: `Option JsNum` where `JsNum` is expected. With main's source `{ ...x }` after an assignment is `TSL-E305`; now the front end extracts it.
    - Fix that I tried: `wholeAtOpenRecord` returns `type` when the parent of `node`, past parentheses and conditionals, is a SpreadAssignment (kind 305 at run time). Then `s1`, `s2`, `{ ...(k ? x : x) }`, `{ ...{ ...x } }` and `s7` are `TSL-E305`, `{ ...(x as U) }` and `{ ...x }` of a value not narrowed stay extracted and agree with Node, and the four presence-test and record-union files pass (45 tests). Typing the merge at the open record as well is the other way, if it covers `{ ...x, w: 3 }`.
  - [x] **F2 (rows).** Rows for F1: the wrong predicate with a spread; `{ ...x }` after an assignment and after `in`; under parentheses, a conditional and a nested spread; and the value not narrowed, which stays admitted. Each kills the mutant that removes the new condition.
  - [x] **F3 (spec).** EL-COMP-007 §6, *Where the context asks for the union itself*, names the spread as the exception (or as what is modelled).
- Accepted: the five deviations. Diff against Deliverables and Out of scope, touches (`--touches-diff` from the worktree: 20 paths, all inside) and the empty tracker diff are as they should be. The object-prototype names stay `TSL-E310`, so `"valueOf" in x` is no hole.
- Acceptance re-run: the two test files and `untagged-record-union` (front) → exit 0, 43 passed; `node scripts/tsl-census.mjs --corpus generality --check` → exit 0.
- Mutants: 14 of my own on `lowerInOfUntagged`, `atOpenRecord`, `wholeAtOpenRecord`, `undeclaredRead`, `presenceTested`, `openRecordOf` and the reliance, 14 killed.
- Probes: about 80 functions against Node. Apart from F1 every one agrees or is refused, among them `as`, `satisfies`, conditionals, `??`, `!`, lambdas, fields, lists, rest, reassignment and aliases of a wrongly narrowed value.
- Next: the implementer fixes F1 to F3; the next review repeats §9 steps 1 to 4 for the new diff and runs the §9.2 gate.

### 2026-12-25T09:44Z · wf169-impl-T-P6-178 · in-progress → review (F1 to F3)
- Did (e09426070):
  - **F1.** `wholeAtOpenRecord` keeps the narrowed type where the value is what an object spread takes: new `isSpread` (`packages/front/src/lower/expr.ts`). It looks through parentheses, `satisfies`, `!`, a conditional and a binary operator (`??`); an `as` ends it. Every form of F1 is `TSL-E305` again, as on main. The other way, the merge typed at the open record, was not taken: the literal's type is the checker's, which `{ ...x, w: 3 }` and the widening rules read too.
  - **F2.** Front: `spreadByPredicate`, `spreadAfterTest`, `spreadAssigned`, `spreadField`, `spreadBeside`, `spreadInParens`, `spreadConditional`, `spreadNested`, `spreadSatisfies`, `spreadNonNull`, `spreadOperand` refused, with the message of the narrowed read; `spreadWhole`, `spreadCast` extracted. Node against Lean: `spreadWhole`, `spreadPassed`, and `spreadCast` under a wrong predicate.
  - **F3.** EL-COMP-007 §6 names the object spread as the exception (still revision 1.44, CCR-EL-394, not merged yet).
- Mutants, by hand, against the front test file, 10 of 10 killed (mutation → first row that fails): the call to `isSpread` removed → `spreadByPredicate`; `SpreadAssignment` answers false → `spreadByPredicate`; always a spread → `passedOn`, `spreadCast`; parentheses not skipped → `spreadInParens`; no wrapper → `spreadConditional`; `as` as a wrapper → `spreadCast`; without `satisfies` → `spreadSatisfies`; without `!` → `spreadNonNull`; without the conditional → `spreadConditional`; without the binary operator → `spreadOperand`.
- Each row under the first mutant: nine of the eleven refused rows are extracted. `spreadNonNull` and `spreadOperand` stay `TSL-E305` there, by another rule (R-Exact, the widening of the literal), and only their message fails. Twelve more forms of `!` and `??` were tried and none was extracted wrongly without the two cases: they keep the rule whole, they close no known hole.
- Probe (25 functions at the reviewer's `U`, extraction only): also refused are `id(x)` passed and returned, `x ?? y` and `k ? x : { ...x }` as arguments, `[...[x]]`, `y = { ...x }` and `{ f: { ...x } }`.
- Acceptance, final tree:
  - `npx vitest run packages/front/test/untagged-presence-test.test.ts packages/translate/test/untagged-presence-test.test.ts` → exit 0, within the 67-file run below.
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0, no change of the census: TSL-C3 stays 124/525.
  - Mutants: above.
  - `pnpm check` exits 0: NOT run, deferred to the sentinel (§9.2). Unticked.
- Affected tests: the 65 front and translate files that name `TSL-E201`, `TSL-E305`, `untagged`, `spreadUpdate` or `spreadMerge` (the `*panic*` files left out), `tests/vitest-projects`, `tests/check-plan` → exit 0, 67 files, 5141 passed.
- Cheap gates and steps, each → exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-178`, `check-registries`, `check-links`, `check-ccr`, `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `drt-mutation --check-fresh`; steps `71-census-freshness`, `71-tsir-determinism`, `73-assumptions`, `88-census-generality-fresh`.
- Tree: d9a422993fbaa95e4912000ba5c454c595c7fd3d (base b8c81461f; main has moved to 9c4b1e26f, T-P6-198, and this branch is not rebased: the reviewer rebases at §9.2 step 3); since then only this entry.
- Baseline-only: n/a (no full check, §9.2).
- Flakes: none.
- Deviations: `{ ...(y ?? x) }` with `y` at the whole union and `x` narrowed is refused, though its literal is typed as the union. Main refuses it too.
- Open: none.
- Next: review of the new diff (§9 steps 1 to 4), then the §9.2 gate.

### 2026-12-25T10:41Z · wf169-rev-T-P6-178 · review → done (approved)
- Reviewed: the diff since 3de1813c3 (F1 to F3), base now 7d264f57e. Touches (`--touches-diff`) inside, no tracker edit on the branch. The deviation (`{ ...(y ?? x) }` refused) is conservative and accepted.
- F1 to F3 closed: every form of F1 is `TSL-E305`, the value not narrowed and `{ ...(x as U) }` stay extracted and agree with Node.
- Probes, throwaway, each function run in Node and `#guard`ed on the emitted Lean: about 60 under wrong predicates (spreads through an immediately called function, a generic call, `||`, `&&`, an assignment, an element, a default, a list, `Object.assign`; the value in fields, lists, maps, tuples, lambdas), and after the rebase 27 with a `Record<string, number>` field, for the literals of T-P6-185. Each one agrees with Node or is refused.
- Mutants of mine, 10 of 10 killed (front presence-test and record-union files): `isSpread` not asked → `spreadByPredicate`; inverted → `passedOn`; one level only → `spreadConditional`; `as` as a wrapper → `spreadCast`; the whole value never at the open record → `passedOn`; the context ignored → `destructured`; an optional declared field admitted → `optionalInMembers`; the test not negated → `tested`; the type of the present read not compared → `narrowerField`; no reliance → the reliance row.
- Acceptance: `npx vitest run packages/front/test/untagged-presence-test.test.ts packages/translate/test/untagged-presence-test.test.ts` → exit 0, 16 passed; `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; mutants above; `pnpm check` exits 0: deferred to the sentinel (§9.2).
- Rebase over T-P6-185, T-P6-193, T-P6-196, T-P6-198 and T-P6-200. Conflicts: one import line of `packages/front/src/lower/expr.ts` (both names kept), the generality census (regenerated: TSL-C3 123 → 124 of 525, as before), `spec/README.md` (this row is now 1.401) and EL-COMP-008 (now 1.119).
- Pre-merge gate (§9.2), on the tree over T-P6-185: `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 232 files, 10231 passed; `packages/translate` → exit 0, 285 files, 4066 passed. Steps 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 88-census-generality-fresh, 89-generality-proofs → exit 0. The fixed list of test files named by the wave → exit 0.
- After T-P6-196 and T-P6-200 (final tree), each → exit 0: `pnpm typecheck:packages`, the three `gen-* --check` of goldens, corpus and loop examples, the generality census, `drt-mutation --check-fresh`, front hygiene, `check-plan`, `--touches-diff`, registries, links, ccr, the ten static steps, the source guards, and the 60 test files on enums, records with no tag, literals at a record and panics (2986 passed). The whole suites were not repeated: T-P6-200 changes only how an enum is collected.
- Flakes: `71-census-freshness` failed once, at load 50 to 60: a different module was `extraction-failed` in each replay. Alone (load 84 falling to 49) → exit 0, 96/986, fresh.
- Baseline-only: n/a (no full check, §9.2).
- Hub `packages/front/src/lower/expr.ts`: the conflict with T-P6-185 is resolved here; T-P6-183 holds it too and rebases over this.
