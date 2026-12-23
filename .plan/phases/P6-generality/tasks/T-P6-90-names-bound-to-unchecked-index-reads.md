---
id: T-P6-90
title: "With `noUncheckedIndexedAccess` off, a name bound to an index read is lowered where its uses take `undefined`: `const tz = m[8]`, `const [, Y] = m`"
phase: P6
lane: front
status: done
owner: wf134-impl-T-P6-90
claimed_at: 2026-12-23T05:04:54Z
size: M
priority: critical-path
depends_on: [T-P6-86, T-P6-88]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/unchecked-index-names.test.ts"
  - "packages/front/test/fixtures/unchecked-index-names/**"
  - "packages/translate/test/unchecked-index-names.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - ".reports/tsl/census/generality/**"
  - "packages/front/src/lower/context.ts"
  - "packages/front/test/flag-dependent-types.test.ts"
  - "packages/front/test/destructuring-declarations.test.ts"
  - "packages/front/test/destructuring-defaults.test.ts"
  - "packages/front/test/destructuring-parameters.test.ts"
  - "packages/translate/test/flag-dependent-types.test.ts"
  - "packages/translate/test/flow-conversions.test.ts"
  - "packages/translate/test/index-semantics.test.ts"
  - "packages/translate/test/fixtures/index-semantics/unchecked/**"
  - "packages/translate/test/fixtures/flow-conversions/unchecked/**"
  - "packages/front/test/lower-panic.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-368
---

# T-P6-90 — names bound to an index read, flag off

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by wf132-impl-T-P6-86, from T-P6-86's Instruction 3 (what still refuses tempo's `fromISO`).

## Goal
With the flag off, a `const` (or a name of a destructuring pattern without a default) bound to an index read holds the read as `T | undefined`, and is lowered when every use of the name takes `undefined` by T-P6-88's rule, or reads it where the program has narrowed `undefined` away. A name with a use that needs the element stays `TSL-E246`.

## Why
With T-P6-86, tempo's `fromISO` is refused `TSL-E246` at the name `Y` (`src/date.ts:14:12`), and `offsetToSecs` at `_` (`src/common.ts:370:10`). Measured on scratch copies of `fromISO` under tempo's flags: the declarations `const [, Y, M, …] = m`, `const tz = m[8]` and `const [, sign, oh, om, …] = tz.match(…)!` are each refused `TSL-E246`; the same body with a default on each of those names is extracted and emitted, so nothing else in it is refused. `date()` calls `fromISO`, and T-P6-03b's properties go through `date()`.

## Read first
- `packages/front/src/lower/stmt.ts` (`bindPatternNames`, `lowerDeclarationList`), `packages/front/src/lower/expr.ts` (`uncheckedIndexReadType`, `useTakesAbsent`; hub, keep the edit local), ADR-EL-006 clause (e), T-P6-27, T-P6-88

## Instructions
1. The checker types every read of the name as the element, so that type is no evidence at any use: decide each use from the model's type of the name, never from the checker's type at the read.
2. In `fromISO`, `Y` and `M` are interpolated (`undefined` prints `undefined`), `tz` is compared, tested and called on after the test, and `sign`, `oh`, `om` are compared, given to `Number` and interpolated.
3. A closure that captures the name, a reassigned `let`, and a name that flows on (an argument, a returned value, an element of a literal) follow the same rule or stay refused; test each.
4. A name no use of which is lowered (`_` in `offsetToSecs`) needs no element.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/unchecked-index-names.test.ts packages/translate/test/unchecked-index-names.test.ts` → exit 0: the shape of `fromISO`, each admitted use with an out-of-range read and an unmatched group, one refused use of each kind, Node-vs-Lean rows
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the committed (regenerated when changed) census; the handoff lists tempo's outcomes before and after for the D-13 §6 core and names the next refusal of each
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/front` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Turning the flag on for a corpus library.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23T06:41Z · wf134-impl-T-P6-90 · in-progress → review
- Note on the prompt: it called this a change-request fix with an existing worktree; there was none and the task was `todo`, so its NEW CLAIM line applied. This is the first implementation. Claim `3f6c79e42` (CCR-EL-368; hub `packages/front/src/lower/expr.ts` shared 1/2; touches + spec 008, the registers, the census). Amendments on `main`: `93ffdecbc` (+ `lower/context.ts`), `13da9602d` (+ the seven tests and two fixtures that pinned `TSL-E246` at the declaration), `f2310e2e1` (+ `lower-panic.test.ts`, after T-P6-89 merged).
- Did:
  - A local bound to an index read (`const x = xs[i]`, a name without a default of a destructuring declaration or parameter, an alias of such a name) is declared `T | undefined`, the flag-on TSIR (`stmt.ts` `bindName`; the register is in `context.ts`, cleared with the local ids). Each use is judged in `lowerIdentifier`, never by the checker's type at the read: where a test of the program proves the name present, the element; else, where T-P6-88's `useTakesAbsent` admits the use, the option; else `TSL-E246` at the use. A call of the name and a write below it follow the same rule.
  - `provenPresent`: the condition of an enclosing `if`, `?:`, `while` or `for`, the left operand of `&&` / `||`, or an earlier `if` of the same statement list whose other branch leaves it; by truthiness, `===` / `!==` with `undefined` or a literal, or `typeof`. It holds in closures, since the name is never assigned again. A wrong proof would fail the model (`getDM`), never give a value.
  - Refused at the declaration: a name assigned again (closures and destructuring assignments included), declared at another type, of an `unknown` element (T-P6-100), a module constant, a nested pattern.
  - Two holes of the shared rule, found while probing and closed for direct reads too. (1) On `main`, `if (v !== xs[i])` over `"a"[]` let the checker exclude `"a"` from `v`: `unitEq([], 0, "a")` was 2 in Node and another value in Lean. Such a comparison of a single-valued read is now refused, unless with a literal or `undefined`. (2) `xs[i] ?? d` is typed as the element alone: refused when `d` is not assignable to it.
- Instructions: 1 as above. 2: `fromISO` is extracted with no change to its text. 3: a closure (`closure`, `closureElement`), a reassigned `let` (four shapes, refused), an argument, a returned value and an item of a literal each have a test. 4: `unused`, and `_` in `offsetToSecs`.
- tempo, D-13 §6 core, before → after, with the next refusal: `fromISO` `TSL-E246` → **extracted**; `date`, `monthDays`, `yearDays`, `addDay`, `sameDay`, `diffDays` (and `monthEnd`, `dayOfYear`) `TSL-E217` → `TSL-E240`, all for one cause: `date()` calls `date.trim()`, an opaque external that "may throw anything", beside its own `Error`. `iso8601`, `iso8601Match`: extracted, unchanged. `offsetToSecs` `TSL-E246` → `TSL-E217` (`validOffset`, `TSL-E213`). Census: tempo 18 → 19 extracted, TSL-C3 14.10 % → 14.29 % (75/525), `TSL-E246` 8 → 6, `TSL-E217` 81 → 36, `TSL-E240` 46.
- **T-P6-03b is not unblocked by this task alone.** Filed **T-P6-99** (critical path; T-P6-03b and T-P6-EXIT wait on it): `String.prototype.trim` as a call form; its Lean function exists. On a scratch copy without the `trim` call, the whole core is extracted (64 values against 19). Filed **T-P6-100**: a name of an `unknown[]` element narrowed by `typeof` emits Lean that does not type-check, with the flag on as well.
- Acceptance:
  - `npx vitest run packages/front/test/unchecked-index-names.test.ts packages/translate/test/unchecked-index-names.test.ts` → exit 0, 125 passed (122 front, 3 translate: 54 functions, each row a `#guard` in real Lean against a Node run, and a control that must fail)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0; no file changed
  - `node scripts/tsl-census.mjs --corpus generality`, then `--check` → exit 0
  - mutants: under Probes
  - `npx vitest run packages/front packages/translate` with `tests/{vitest-projects,check-plan,check-builtin-ids,census-generality,mutation-scope}.test.ts` → exit 1, 13201 passed, 1 failed: `vitest-projects` rule (d), the new translate test not yet in `SPAWNING_TESTS`. Fixed in the next commit (that one line); `vitest-projects` with the two task files → exit 0, 132 passed. No source changed after the suites.
  - `pnpm check` → deferred to §9 step 5
- Pre-review gate, one module each with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>` → exit 0: 10, 11, 12, 14, 67, 70, 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75, 76, 79, 80-drt-pr, 80-lake-oracle, 83, 84, 85, 86, 87, 88, 89.
- Cheap gates → exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-90`, `check-registries`, `check-links`, `check-ccr`, `check-lean-axioms.mjs TsLeanCorpus`, `gen-loop-examples.mjs --check`, `drt-mutation.mjs --check-fresh`.
- hub packages/front/src/lower/expr.ts: clean with T-P6-94 (`git merge-tree --write-tree --name-only tsl/T-P6-94-json-stringify-absent HEAD` → exit 1 on the append-only `spec/README.md` and EL-COMP-008 histories only)
- Tree: `5a567403f27572f07212d7fcc6e5ffb5b3ad003b` (before this entry), base `bded06a2e`
- Baseline-only: n/a (no full check run)
- Probes: 91 hand-applied mutants on the final source, 90 killed, each by `packages/front/test/unchecked-index-names.test.ts` (with `unchecked-index-uses` and `destructuring-declarations`). By group, mutation → killing test:
  - the read: never proven, never held, always / never takes → inThen, returnedElement, template; the register not cleared → "judged in its own declaration only"; the callee guard dropped / always → calledAbsent / called
  - `bindName`: assigned again, by spelling, `unknown`, other type, option type, element type, not registered, declared type kept → reassigned, forName, unknownElement, wider, annotatedOption, afterReturn; the scan of the own declaration only / of a shorthand's property → reassigned / reassignedShorthand; the write guard dropped / always → fieldWrite / "a write below a name"
  - `??`, `===`, declaration and pattern clauses: 9 → nullishRead, rightOfNullish, oneValueRead, oneValueConstant, "a module constant", nestedPattern
  - `absentElementType`: 4 → negatedLocal, honestAlias, honestElement, alias
  - `provenPresent` (20), `provesPresent` (20), constants (7), `leaves` (9), `testsElementOption` (3): each clause removed, widened or inverted → the fixture function named for it (inElse, whileTest, forInitializer, rightOfOr, beforeTest, afterThenOnly, eitherAnd, eitherRight, comparedUnknown, typeofOtherName, numberTest, afterHalfLeaves, provenTest, …)
  - Survivor, equivalent: `provesPresent` through any prefix operator (not only `!`). The condition is lowered before the read it guards, and `-x`, `+x`, `~x` of a name that may be absent refuse it there.
  - The first round left 25 alive: 22 are killed by tests added since, two were of redundant guards, now removed, and one is the survivor above.
- Regenerated artifacts: the generality census (`census.json`, `report.md`); goldens, Lean corpus and digest unchanged
- Flakes: none
- Evidence: the committed census; scratch logs under the worktree's `.tmp/`
- Deviations:
  1. The new fixture is not in the `lower-panic` sweep; the new checker reads are reached there through `flag-dependent-types`, whose query list gains `isAssignable`.
  2. A tested `&&` / `||` of a name differs from the flag-on TSIR, as for a direct read (T-P6-88); its rows agree with Node.
- Open: `x.n++` below a name that may be absent is refused `TSL-E215`, whose text does not name the cause. Not followed as proofs, so refused: a test held in a variable, a type predicate, `x && x.length` as a value.
- Next: T-P6-99, then T-P6-03b's core can be measured again. T-P6-93 waits on this task for `lower-panic.test.ts`.

### 2026-12-23T07:11Z · wf134-rev-T-P6-90 · review → in-progress (changes requested)
- Findings:
  - [ ] **F1 (blocking, silent wrong value).** A read of a `null` element is held as `option(null, undef)`, a type the mapper itself refuses (`TSL-E103`, "union of only null and undefined"; flag on, every function below is `TSL-E103`). The translator folds `x === null` over it to `false`: `export function f(xs: null[], i: number): boolean { const x = xs[i]; return x === null }` on `([null], 0)` is `true` in Node and `false` in the emitted Lean, which compiles. Same for `x !== null`, `if (x === null)`, `const [x] = xs`; `m.k` of a `Record<string, null>` and an element declared by an alias (`type Nu = null`) are admitted too, and `v === x` with `v: number | null` emits Lean that does not type-check. On `main` every one of these names is refused `TSL-E246`: this branch admits them. The direct read `xs[i] === null` has the same wrong value on `main` (T-P6-88); it goes through the same line, so close both. Tried by the reviewer: in `expr.ts` `uncheckedIndexReadType`, `if (element.k !== "option" && element.k !== "null" && takesAbsent())` refuses all of them `TSL-E246`, and `unchecked-index-names`, `unchecked-index-uses` and `flag-dependent-types` (front) stay green (241 passed). Add refused fixture functions for a direct read, a name, a pattern name, a map read and an aliased `null` element, and name the case in the `TSL-E246` row of EL-COMP-008.
  - [ ] **F2 (missing test).** Surviving mutant: `constantOperand` taking any library constant as `undefined` (`=== constantBySpelling("undefined")!.id ? ABSENT` → `!== undefined ? ABSENT`). It then takes `if (x !== Infinity) return x + 1` (or `NaN`) over `number[]` as a proof that `x` is present. The code is right today; add that function to the refused list.
- Acceptance, on the branch rebased onto `b7b6ece4d` (plan commits only):
  - `npx vitest run packages/front/test/unchecked-index-names.test.ts packages/translate/test/unchecked-index-names.test.ts` → exit 0, 125 passed
  - `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, `tsl-census.mjs --corpus generality --check` → exit 0 each
  - `npx vitest run packages/front packages/translate` → exit 0, 418 files, 12868 passed
  - `pnpm check` → not run (no approval)
- Cheap gates → exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-90`, `check-registries`, `check-links`, `check-ccr`, `tests/{vitest-projects,mutation-scope}.test.ts`. No tracker edit on the branch. The per-module check-steps were not re-run.
- Tree: `b69f717f87cdc1b7bb086d6a981b64604efd5596` (before this entry), base `b7b6ece4d`
- Baseline-only: n/a (no full check run)
- Probes: 20 hand-applied mutants, 19 killed, 1 survivor (F2). About 130 throwaway functions extracted flag off and flag on, the extracted ones with rows run in Node and in Lean: the only wrong values are F1's.
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: 1 to 5 accepted.
- Open (not blocking): `if (x === s) switch (s) …` with `s?: "a" | "b"`, both absent, fails the model where Node returns a value, since the checker narrows `s` by the element type. It is loud, and the shared rule for direct reads admits the same comparison.
- Next: fix F1 and F2, then repeat the acceptance commands; the census must stay fresh. The reviewer re-runs the finding tests and the pre-merge gate.

### 2026-12-23T07:40Z · wf134-impl-T-P6-90 · in-progress → review
- Did (commit `a4d2b336c`):
  - [x] **F1.** `expr.ts` `uncheckedIndexReadType` no longer gives a `null` element the type `null | undefined`: the read is `TSL-E246` whatever its use, as one of a `T | null` element already was. That line serves names, pattern names, map reads and direct reads, so the wrong value of `xs[i] === null` that `main` has is closed too. Refused fixture functions: `nullRead` (direct), `nullName`, `nullPattern`, `nullMapRead`, `nullAliased`. The `TSL-E246` row and the 1.103 history entry of EL-COMP-008 name the case.
  - [x] **F2.** `differsFromInfinity` (`if (x !== Infinity) return x + 1`) is in the refused list. No `NaN` twin: the checker itself rejects a comparison with `NaN`, and the fixture must type-check.
- Acceptance:
  - `npx vitest run packages/front/test/unchecked-index-names.test.ts` → exit 0, 128 passed; the translate file of the same name ran in the suite below
  - `npx vitest run packages/front packages/translate tests/vitest-projects.test.ts tests/mutation-scope.test.ts` → exit 0, 420 files, 12885 passed
  - `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check`, `tsl-census.mjs --corpus generality --check` → exit 0 each
  - `pnpm check` → deferred to §9 step 5
- Pre-review gate, one module each with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>` → exit 0: 10, 11, 12, 14, 67, 70, 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75, 76, 79, 80-drt-pr, 80-lake-oracle, 81 to 89.
- Cheap gates → exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-90`, `check-registries`, `check-links`, `check-ccr`.
- hub packages/front/src/lower/expr.ts: clean with T-P6-94 (`git merge-tree --write-tree --name-only tsl/T-P6-94-json-stringify-absent HEAD` → exit 1, conflicts in `spec/README.md` and `spec/components/008-tsl-diagnostics.md` only)
- Tree: `1bb94608589710fc7c26063642dd4857aee29fac` (before this entry), base `b7b6ece4d`; not rebased, `main` is ahead by plan commits only
- Baseline-only: n/a (no full check run)
- Probes: 3 mutants, 3 killed by `packages/front/test/unchecked-index-names.test.ts`: `element.k !== "null"` removed → the five `null` functions; inverted → 119 tests; `constantOperand` `=== constantBySpelling("undefined")!.id` → `!== undefined` (the reviewer's survivor) → `differsFromInfinity`
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: none
- Open: none new
- Next: review of this diff, then the pre-merge gate.

### 2026-12-23T07:58Z · wf134-rev-T-P6-90 · review → in-progress (changes requested)
- F1 and F2 of the first review are fixed: every `null` element read tried is `TSL-E246` (list under Probes), and the `Infinity` mutant is killed. Two small findings remain, both on the `T | null` half of the same line. No wrong value was found.
- Findings:
  - [ ] **F3 (false statement in the spec).** The `TSL-E246` row of EL-COMP-008 now says of an element typed `null`, "or `T | null`": "no type of the model holds both `null` and `undefined` (`TSL-E103` with the flag on)". That is true of a `null` element and false of a `T | null` one: `number | null | undefined` is `option(num, both)`, and with the flag on `export function f(xs: (number | null)[], i: number): boolean { return xs[i] === null }` is extracted, as are the same read bound to a name, in a template, returned at `number | null | undefined`, and under `??`. The doc comment of `uncheckedIndexReadType` (`expr.ts`) says the same. Give the two cases their own reasons: a `null` element has no type for `null | undefined` (`TSL-E103` with the flag on); a `T | null` element is refused with the flag off as a limit of this lowering, which builds only `T | undefined` and not `none: "both"`. Keep the refusal; lowering that read is not part of this task.
  - [ ] **F4 (missing test).** Surviving mutant: `element.k !== "option"` removed from that line. All of `packages/front` (9493 tests) and `packages/translate` (3381) stay green with it. `const x = xs[i]; return x === null` over `(number | null)[]` is then extracted at the nested type `option(option(num, null), undef)`, which only the translator stops (`TSL-E500`). Before this task such a name was refused at its declaration; now this guard alone refuses it. Add two refused fixture functions over `(number | null)[]`: a direct read and a name.
- Acceptance, on the branch rebased onto `a139f4fb5` (plan commits only, no conflict):
  - `npx vitest run packages/front/test/unchecked-index-names.test.ts packages/translate/test/unchecked-index-names.test.ts` → exit 0, 131 passed
  - `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check`, `tsl-census.mjs --corpus generality --check` → exit 0 each
  - `npx vitest run packages/front` and `npx vitest run packages/translate` → exit 0 each, but run with the F4 mutant applied; not re-run on the clean tree
  - `pnpm check` → not run (no approval)
- Cheap gates → exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-90`, `check-registries`, `check-links`, `check-ccr`; the eight train-bounce guard files → exit 0, 312 passed. No tracker edit on the branch. The per-module check-steps were not re-run.
- Tree: `ebe4a0bd96db21f9264cf6c41848b78ff3f939f0` (before this entry), base `a139f4fb5`
- Baseline-only: n/a (no full check run)
- Probes: 11 hand-applied mutants of `expr.ts` and `stmt.ts` against `unchecked-index-names` and `unchecked-index-uses` (front): 9 killed, 2 survivors. One is F4. The other, `type.k` for `element.k` in the `null` clause, is equivalent as far as tried: an alias of `null`, and an alias of that alias, already read as `null`. Dropping `nullAliased` from the test's list is caught. About 50 throwaway functions extracted flag off and flag on (`null` elements through aliases, maps, patterns, parameters, `??`, `!`, `typeof`, a test, a nested array, a generic; constants and labels as tests): each one extracted with the flag off is extracted with it on. Extraction only: no new Node-against-Lean rows beyond the committed ones.
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: none claimed.
- Next: fix F3 and F4 (text, a comment and two fixture functions). The reviewer then reads that diff, re-applies the F4 mutant and runs the pre-merge gate.

### 2026-12-23T08:20Z · wf134-impl-T-P6-90 · in-progress → review
- Did (commit `ec782f6c0`; no change of behaviour: `expr.ts` changes in a comment only):
  - [x] **F3.** The `TSL-E246` row of EL-COMP-008 and the doc comment of `uncheckedIndexReadType` give the two elements their own reasons. `null`: no type of the model is `null | undefined` (`TSL-E103` with the flag on). `T | null`: a limit of the lowering with the flag off, which builds only `T | undefined`; the model holds `T | null | undefined`, and the front-end lowers the read at that type with the flag on. The refusal is kept.
  - [x] **F4.** Two functions over `(number | null)[]` are in the refused list: `nullableRead` (direct) and `nullableName`. One more test pins the reason given in F3: with the flag on both are extracted, at `option(num, both)`.
- Acceptance:
  - `npx vitest run packages/front/test/unchecked-index-names.test.ts packages/translate/test/unchecked-index-names.test.ts` → exit 0, 134 passed
  - `npx vitest run packages/front packages/translate tests/vitest-projects.test.ts tests/mutation-scope.test.ts tests/check-plan.test.ts` → exit 0, 421 files, 13123 passed. Three words of the spec row ("the front-end lowers") were edited just after this run started; the gates below ran on the final text.
  - `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check`, `tsl-census.mjs --corpus generality --check` → exit 0 each
  - `pnpm check` → deferred to §9 step 5
- Pre-review gate, one module each with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>` → exit 0: 10, 11, 12, 14, 67, 70, 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75, 76, 79, 88. Not re-run, since no executable source changed: 80 to 87 and 89 (green in the previous entry).
- Cheap gates → exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-90`, `check-registries`, `check-links`, `check-ccr`.
- hub packages/front/src/lower/expr.ts: clean with T-P6-94 (`git merge-tree --write-tree --name-only tsl/T-P6-94-json-stringify-absent HEAD` → exit 1, conflicts in `spec/README.md` and `spec/components/008-tsl-diagnostics.md` only)
- Tree: `6d19a25ddf1a5a2e8f6ff3d77d417cbc075a7dff` (before this entry), base `a139f4fb5` (`main` HEAD)
- Baseline-only: n/a (no full check run)
- Probes: the surviving mutant, `element.k !== "option"` removed → killed by `packages/front/test/unchecked-index-names.test.ts` (`nullableRead`, `nullableName`). Throwaway, flag off and on: a `Record<string, number | null>` read and a pattern name over `(string | null)[]` are `TSL-E246` with the flag off and extracted at `none: "both"` with it on, so the new sentence holds for them too.
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: none
- Open: none new
- Next: review of this diff, then the pre-merge gate.

### 2026-12-23T08:45Z · wf134-rev-T-P6-90 · review: approved (train)
- F3 and F4 are fixed. The `TSL-E246` row and the comment give each element its own reason, and both reasons hold: 13 throwaway functions over `T | null` elements (template, `??`, return, map, pattern, parameter, alias, test, …), extracted flag off and flag on; every index read of such an element that may be out of range is `TSL-E246` with the flag off and extracted with it on.
- Acceptance, on the branch at base `a139f4fb5` (`main` HEAD, no rebase needed):
  - `npx vitest run packages/front/test/unchecked-index-names.test.ts packages/translate/test/unchecked-index-names.test.ts` → exit 0, 134 passed
  - `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check` → exit 0 each
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0
  - `npx vitest run packages/front packages/translate` → exit 0, 418 files, 12877 passed
  - `pnpm check` → not run: the merge train's (§9.1)
- Pre-merge gate: `npx vitest run packages/tsir` → exit 0, 2130 passed; the eight train-bounce guard files → exit 0, 312 passed. One module each with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>` → exit 0: 10, 11, 12, 14, 67, 70, 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75, 76, 79, 80-drt-pr, 80-lake-oracle, 82 to 89.
- Cheap gates → exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-90`, `check-registries`, `check-links`, `check-ccr`, `drt-mutation.mjs --check-fresh`. No tracker edit on the branch.
- Tree: `7480266c990bcd65f4b756bf647e9fa18df70e55` (before this entry), base `a139f4fb5`
- Baseline-only: n/a (no full check run)
- Probes: 13 hand-applied mutants (10 of `expr.ts`, 1 of `stmt.ts`, 1 of the test, 1 of the fixture), 13 killed by `packages/front/test/unchecked-index-names.test.ts`. The survivor of the last review (`element.k !== "option"` removed) is killed by `nullableRead` and `nullableName`, the first review's by `differsFromInfinity`.
- Regenerated artifacts: the generality census, fresh; goldens, Lean corpus and digest unchanged (R4: nothing to commit)
- Flakes: none
- Deviations: none claimed; those of the first handoff were accepted in the first review.
- hub packages/front/src/lower/expr.ts: clean with T-P6-94 (conflicts in `spec/README.md` and `spec/components/008-tsl-diagnostics.md` only). Both tasks hold the hub: §8.1 rule 5 keeps them off the same train unless they are rebased onto each other and gated together.
- Open (not blocking, older than this task): an index read of a `T | null | undefined` element, whose checker type does admit `undefined`, is `TSL-E246` too with the flag off, by the same line; the comment and the spec row do not name it. It is a loud refusal.

train: ready

### 2026-12-23T09:20Z · wf134-train-1 · review → done (merge train, §9.1)
- full gate: train wf134-train-1, `TSL_CHECK_PROFILE=ci pnpm check` → exit 0, "all steps passed"; vitest 641 of 642 files, 17973 passed, 3 failed: the 3 known `evaluate-decision.differential` tests (baseline-only: yes). It skips check-step 68 and the 6 Stryker-starting test files (§14).
- Train: T-P6-92, then T-P6-90, stacked on `main` a139f4fb5 with no conflict; the gate ran on the top of the stack, 2115d3dca. `main` had not moved when it ended. Only the handoff commits follow it.
- R4 on the top of the stack: `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check` → exit 0; `node scripts/tsl-census.mjs --corpus generality` rewrote the census byte-identical; the digest is not listed. Nothing to commit.
