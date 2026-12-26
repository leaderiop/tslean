---
id: T-P6-215
title: "`Array.isArray(v) ? show(v[0]) : \"\"` is refused TSL-E100: an element of a narrowed `unknown` value is no `unknown` value"
phase: P6
lane: front
status: done
owner: wf184-impl-T-P6-215
claimed_at: 2026-12-26T02:30Z
size: S
priority: normal
depends_on: [T-P6-206, T-P6-217, T-P6-237]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/element-of-narrowed-unknown.test.ts"
  - "packages/front/test/fixtures/element-of-narrowed-unknown/**"
  - "packages/translate/test/element-of-narrowed-unknown.test.ts"
  - "packages/translate/test/fixtures/element-of-narrowed-unknown/**"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/test/unknown-element-is-array.test.ts"
  - "packages/front/test/fixtures/unknown-element-is-array/input.ts"
  - "packages/front/test/fixtures/unknown-element-is-array/refused.ts"
  - "packages/translate/test/named-unknown-list.test.ts"
  - "packages/translate/test/fixtures/named-unknown-list/refused.ts"
  - "packages/translate/test/fixtures/named-unknown-list/input.ts"
  - "packages/translate/test/unknown-element-after-nil-test.test.ts"
  - "packages/translate/test/fixtures/unknown-element-after-nil-test/refused.ts"
  - "packages/translate/test/fixtures/unknown-element-after-nil-test/input.ts"
  - "packages/translate/test/unknown-element-names.test.ts"
  - "packages/translate/test/fixtures/unknown-element-names/input.ts"
  - "packages/translate/test/unknown-element-nil-test.test.ts"
  - "packages/translate/test/fixtures/unknown-element-nil-test/refused.ts"
  - "packages/translate/test/fixtures/unknown-element-nil-test/input.ts"
  - "packages/translate/test/unknown-inside-literals.test.ts"
  - "packages/translate/test/fixtures/unknown-inside-literals/refused.ts"
  - "packages/translate/test/fixtures/unknown-inside-literals/input.ts"
  - "packages/translate/test/unknown-tuple-member-narrowing.test.ts"
  - "packages/translate/test/fixtures/unknown-tuple-member-narrowing/refused.ts"
  - "packages/translate/test/fixtures/unknown-tuple-member-narrowing/input.ts"
  - "packages/translate/test/fixtures/unknown-element-names/unchecked/input.ts"
  - ".reports/tsl/census/generality/**"
  - "packages/front/test/fixtures/unknown-holder-panic/input.ts"
  - "fixtures/README.md"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/translate/test/present-by-claimed-intersection.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-215 — element of a narrowed unknown in place

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf176-impl-T-P6-210: found by the probe of that task, with no `?.` in play unless said. Loud: a located refusal.

## Goal
An element of an `unknown` value that `Array.isArray` narrowed is an `unknown` value wherever it is used.

## Why
```ts
function show(v: unknown): string { return typeof v === "string" ? v : typeof v }
export function read(v: unknown): string { return Array.isArray(v) ? show(v[0]) : "no" }
```
is refused: "`any` reached through another declaration". The same for `e.v[0]` and `xs[0][0]`. The checker narrows to `any[]`, whose element it types `any`; the front takes the narrowed list for a list of `unknown` values (its length, a `for…of` over it and its callbacks are accepted), but not an element read of it: `v[0] === null` is refused too.

Two more reads that hold the checker's `any` in the same way (added 2026-12-25 by wf177-impl-T-P6-214, TSL-E100 at the parameter `x` of the last callback):

```ts
v.filter((x) => x !== null).map((x) => show(x))          // `v`, `e.v` or `Object.values(e.v)`, a list that `filter` gives back
typeof xs[0] === "object" && xs[0] !== null ? Object.values(xs[0]).map((x) => show(x)) : []   // accepted for `v` and for `e.v`
```

In the second the element itself is lowered at the checker's `object`, not as the carrier (`unknownReadType` reads a name and a field, never an element).

## Read first
- `packages/front/src/lower/expr.ts`: `unknownReadType`, `narrowedUnknownElement`, `carrierFieldDeclared`, `lowerElementAccess`
- `packages/front/test/fixtures/unknown-element-is-array/refused.ts`: what is refused on purpose (an element declared `any`)

## Instructions
1. Red first: a local, a parameter, a field and an element, each narrowed, whose element is passed, bound, returned and tested. The two reads added to the Why too.
2. Type the element by the receiver, a list of `unknown` values. An element declared `any` keeps its refusal.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/element-of-narrowed-unknown.test.ts packages/translate/test/element-of-narrowed-unknown.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form of instruction 1 that is admitted
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The reads of a list and of a record field through `?.` (T-P6-210).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T22:21Z · wf177-impl-T-P6-215 · in-progress → blocked
- Did, one rule instead of a case per form: what holds an `unknown` value is typed by the carrier it holds, not by the checker's image of the narrowing (`any`, `any[]`, `{}`, a union of kinds).
  - `lower/expr.ts`: an element, a tuple member and a name of an array pattern are typed by the receiver (`elementReadType`, over `unknownReadType` as a name and a field are). What `filter` keeps of such a list is that list, by the fact of its form (`keptUnknownsType`, `unknownOperands: "kept"`). `yieldsUnknownElements` follows lists of lists, names of lists and `filter`. Removed: `narrowedUnknownElement`, `narrowedUnknownName`, `constElementOf`, `unknownCallbackParamOf`, `unknownForOfBindingOf`, `isCarrierKind`, `CARRIER_READS`, `namesCarrierRead`, which found the same fact again from the syntax at each read.
  - `lower/context.ts`, `lower/stmt.ts`: a callback parameter, a `for…of` binding and a declared name are recorded as the carrier when they are bound (`bindCarrierName`, `carriedType`). A declaration that states a type for a value the checker types `any` is refused `TSL-E100` (`unprovenClaim`): no test proved it.
- Red before: the tests, the bindings, the lists in lists, the results of `filter` and `Object.values(xs[0])` were `TSL-E100`; `show(v[0])` itself was already admitted by T-P6-204.
- A defect found and fixed here: `const v: unknown = [null, undefined]` was bound at the list and passed to an `unknown` parameter with no conversion, which Lean rejected (`array-of-nils-into-unknown.test.ts`). Rows `listAtUnknown`, `listAtUnknownLet`, `literalAtUnknown` hold it.
- Acceptance:
  - `npx vitest run packages/front/test/element-of-narrowed-unknown.test.ts packages/translate/test/element-of-narrowed-unknown.test.ts` → exit 0. Every function of the translate fixture is run in Node and `#guard`ed in Lean; an own-key read of an element that is no object, which the checker allows on `any`, is a model failure, never a value.
  - `gen-tsir-goldens.mjs --check` → exit 0, 53 byte-identical; `gen-corpus-lean.mjs --check` → exit 0, 158 byte-identical
  - `pnpm check`: deferred to the sentinel (§9.2)
- `main` against the branch over 522 fixture projects and the corpus (15290 outcomes, and the TSIR and Lean text of each function): no extracted function is lost, and the emitted text of a function that was admitted changes for one, `recordName` (the element is passed whole, no longer rebuilt from its entries).
- Other gates, exit 0 each: `pnpm typecheck:packages`; `check-front-hygiene.mjs`; `check-plan.mjs`; `check-plan.mjs --touches-diff T-P6-215` (34 paths, all inside); `gen-loop-examples.mjs --check`; check-steps 71-tsir-determinism, 71-census-freshness, 72, 73, 74; `tsl-census.mjs --corpus generality --check`; `vitest run packages/cli/test/verify.test.ts -t "exits 0, writes a schema-valid report"`. Rebased onto 1d1c188b4, then onto d14f05ec9 (T-P6-245, no file in common but the append-only one): 99 translate files of reads, names, lists, constants and mutation rows, 971 passed; 62 front and guard files, 3362 passed.
- Mutations (hand-applied, front tests then translate tests with Lean): 47 mutants, 41 killed (one of them, a kind noted as landed, by the goldens check alone), 6 equivalent. Two more survivors showed a check that did nothing, and it is removed.
  - Survivors, equivalent: `yieldsUnknownElements` without its list test, for any member, or for `filter` of any list (the type of the receiver refuses the call with the same code and place); `Object.values` with another number of arguments (TS2554); the `unknown` element test of the `for…of` record (a record of another type is read only where the checker's type is refused, and is then the same refusal); the refusal of a pattern element (a declared name has no narrowing, the type needs the branch).
- Regenerated artifacts: `.reports/tsl/census/generality/**` changed: `isRange` of `std-semver` is no longer refused `TSL-E100`, only for its dependency `isComparator` (`TSL-E217`). The rates are unchanged. Goldens and corpus unchanged; the corpus digest test passes unchanged.
- Refusals that moved: a read of an `unknown` element at a type that is no kind of the carrier was extracted and refused by the translator (`TSL-E500`); it is refused by the front end, located (`TSL-E101`, `TSL-E305`). The pins of six translate tests follow. The rows `rebound` of three `refused.ts` and `refusedNarrowed` are admitted now, with their values judged in Lean.
- Hub `packages/front/src/lower/expr.ts`: clean with T-P6-206 (`git merge-tree`; `fixtures/README.md` conflicts, append-only)
- Flakes: check-step 88 failed once with `luxon@4262a38: extract exited 2` (as T-P6-139 recorded, load 57), and not again.
- Deviations: (1) `touches` amended on `main` four times, two `src` files (`stmt.ts`, `context.ts`: the name is bound there). (2) The pre-review line of `lower-panic` is not green, see *Blocked*. (3) `return v[0]` or `f(v[0])` at another type is refused by the translator (`TSL-E512`), as the parameter of a callback was before; only a declaration is refused by the front end.
- Open: T-P6-238 (`slice`, `at`, `find`, `concat`, `reduce`, the callbacks with an index, over a list of `unknown` values), T-P6-239 (the translator re-types reads the front end now types: 0 of 620). T-P6-221 loses its second example (`const y = x`); its file and that of T-P6-219 say what is left.
- **Blocked** (PROTOCOL §6.3 (c)) by T-P6-206, which holds the two files of the panic sweep and was sent back a fourth time after 2 h 40 min of waiting. `lower-panic.test.ts` and `lower-panic-fixtures.test.ts` have 8 failures here, all from entries that name queries this task removes; no contained panic makes the front end accept anything. The edits left, checked in a scratch worktree (both files → exit 0, 267 passed), never committed:
  - `packages/front/test/support/lower-panic-sweep.ts`, `SWEEP`: `"unknown-inspection"` without `"symbolAt", "primaryDeclaration"`; `"unknown-holder-panic": ["typeAt", "typeOfSymbol", "tupleElements"]`.
  - `packages/front/test/lower-panic.test.ts`, entry `expr.ts:282/:280`: `sites` without `"src/lower/expr.ts|const symbol = certain(() => ctx.adapter.symbolAt(node))"`.
- Unblocking condition: T-P6-206 `done`.
- Next: rebase onto `main`, add the two files to `touches`, make the three edits, run the two files with `packages/front/test/element-of-narrowed-unknown.test.ts` and `library-container-names.test.ts`, set `review`. The reviewer runs the whole suites of `packages/front` and `packages/translate`.

### 2026-12-26T02:57Z · wf184-impl-T-P6-215 · blocked → in-progress → review
- Taken over from wf177-impl-T-P6-215 and claimed again on `main` (85161aaf8). T-P6-206 was done, but T-P6-217 (`stmt.ts`, `expr.ts`, three test files) and T-P6-237 (`lower-panic-sweep.ts`) then held files of this task: both are in `depends_on`, and both were done before the claim. Hub `packages/front/src/lower/expr.ts` shared 1/2.
- Did:
  - The three edits the last entry left, in `lower-panic-sweep.ts` and `lower-panic.test.ts`.
  - Rebased onto 85161aaf8. Conflicts resolved in `fixtures/README.md` and `vitest.config.ts` (both sides kept), in the two files of `unknown-element-names` (T-P6-217's rows kept: with the flag off a name is admitted, so `refusedName` and `refusedPattern` of the unchecked fixture are gone) and in `expr.ts`:
    - `lowerIdentifier`: the carrier record of a name comes first; a declared type keeps T-P6-253's `withoutLostNils`.
    - `elementReadType` takes the optional chain: a place that holds no `unknown` is read at `placeReadType` (T-P6-253), the others by the carrier.
    - `atUnknownPlace`: an element that may be absent lands first (T-P6-217), then only a carrier does.
  - New test row set: every function of the translate fixture is run again with `noUncheckedIndexedAccess` off (`tsconfig.unchecked.json`), which neither task pinned.
- One outcome moved, `unknownItem` of T-P6-253's `refused.ts` (`isAnyText(xs[0]) ? xs[0] : ""` over `unknown[]`): refused by the translator (`TSL-E512`) and no longer by the front end (`TSL-E108`), as every read of the carrier at another type is. `present-by-claimed-intersection.test.ts` added to `touches` for it.
- Acceptance, on the final tree:
  - `npx vitest run packages/front/test/element-of-narrowed-unknown.test.ts packages/translate/test/element-of-narrowed-unknown.test.ts` → exit 0 (in the affected set below)
  - `gen-tsir-goldens.mjs --check` → exit 0, 53 byte-identical; `gen-corpus-lean.mjs --check` → exit 0, 158 byte-identical
  - `pnpm check`: deferred to the sentinel (§9.2)
- Tests, exit 0 each: the four `lower-panic*.test.ts` files with `tests/vitest-projects.test.ts` (421 passed); 31 affected front files (1917 passed); 59 affected translate files, the `mutation-expr-s*` rows included (638 passed); `tests/*guard*.test.ts packages/*/test/*guard*.test.ts` (267 passed); `verify.test.ts -t "exits 0, writes a schema-valid report"`.
- Gates, exit 0 each: `pnpm typecheck:packages`; `check-front-hygiene.mjs`; `check-plan.mjs`; `check-plan.mjs --touches-diff T-P6-215` (37 paths, all inside); `gen-loop-examples.mjs --check`; check-steps 71-tsir-determinism, 71-census-freshness, 72, 73, 74; `drt-mutation.mjs --check-fresh`; `tsl-census.mjs --corpus generality --check`. The static steps of §9.2 rule 3 → exit 3, their pass.
- Mutations of the functions the conflict changed (hand-applied; the unmutated run of the same 10 files passes): 10, 9 killed by the tests, 1 by the goldens check.
  - `lowerIdentifier`: declared type dropped → translate `element-of-narrowed-unknown`; lost nils kept → `present-by-claimed-intersection`; carrier record ignored → translate `element-of-narrowed-unknown`.
  - `elementReadType`: carrier rule off → `reads-of-an-absent-tuple`; `placeReadType` dropped, and the optional chain dropped → `present-by-claimed-intersection`; refusal ignored → front `element-of-narrowed-unknown`.
  - `atUnknownPlace`: absent element not landed → `unchecked-element-as-unknown`; nothing lands → `unknown-inside-literals`; a read at any type lands → survives the tests, killed by `gen-tsir-goldens.mjs --check` (exit 1, on the draft of this rebase; the function is the same).
- hub conflict resolved: `packages/front/src/lower/expr.ts`, `lowerIdentifier`, `lowerElementAccess`, `atUnknownPlace`, mutations 10/10 killed.
- Deviations: `touches` amended by the claim (3 test files). The 47 mutants and the `main`-against-branch comparison of the last entry were not run again after the rebase.
- Open: as in the last entry (T-P6-238, T-P6-239, T-P6-221, T-P6-219). Next: the reviewer runs the whole suites of `packages/front` and `packages/translate`.

### 2026-12-26T03:45Z · wf184-rev-T-P6-215 · review → in-progress (changes requested)
- Reviewed on the tree rebased onto af8113fb4 (clean; `main` had gained plan commits only). The resolved hunks of `lowerIdentifier`, `elementReadType` and `atUnknownPlace` were read: no finding.
- Findings:
  - [ ] **A stated list type is an unproven claim too.** `unprovenClaim` (`packages/front/src/lower/stmt.ts`) returns early for every carrier type the declaration states (`isCarrierType(type)`), so `const x: unknown[] = v[0]` after `Array.isArray(v)` is admitted, although the checker types `v[0]` `any` and no test proved a list. `main` refuses it `TSL-E100`; the branch emits it, and for `v = ["s"]`, with `x` passed to an `unknown` parameter, Node returns `"s"` where Lean is a model failure (`asArr`). It is loud, never a wrong value, but it is the claim this function exists to refuse, and the branch refuses it in every other form probed: the `let`, the argument, the field, the return and the arm of a `?:` (`TSL-E512`), the assignment (`TSL-E101`); and at `string[]`, `[unknown]` and `Record<string, unknown>` (`TSL-E100`).
    - The forms that get through: `const x: unknown[] = v[0]`, its value read whole, by `length` or by `map`; the same through an alias `type Us = readonly unknown[]`; `const x = v[0]; const y: unknown[] = x`; `const [y]: readonly unknown[] = v[0]`; `for (const x of v) { const y: unknown[] = x; … }`.
    - The rule: the claim is proven when the declaration states `unknown`, or when it states a list of `unknown` values and the value is lowered as such a list. A correction tried in a scratch worktree, not committed: `if (!isCarrierType(init.type) || isUnknownType(type) || (!isUnknownType(init.type) && isCarrierType(type))) return undefined`. Those forms are then all `TSL-E100`; `const y: unknown[] = v`, the same with `let`, `const [y]: readonly unknown[] = v`, and `const y: unknown[] = v[0]` after `Array.isArray(v[0])` stay admitted and agree with Node; 12 test files of the diff pass (117 tests).
    - Correct the comment of `unprovenClaim` with it.
  - [ ] **Rows for it.** No test pins the admission or the refusal (the correction changes no result). Add those forms to `packages/front/test/fixtures/element-of-narrowed-unknown/refused.ts`, and the four proven ones to `input.ts` of the translate fixture, with their values judged in Lean. Kill the mutant that puts the present condition back.
- Commands, exit 0 each: `npx vitest run` of the two acceptance files (60 passed); `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` (243 files, 10755 passed, RECORDED dc0844882281285a); `pnpm typecheck:packages`; `check-front-hygiene.mjs`; `check-plan.mjs`; `check-plan.mjs --touches-diff T-P6-215` (37 paths, all inside); `gen-tsir-goldens.mjs --check` (53); `gen-corpus-lean.mjs --check` (158). Tracker diff of the branch: empty.
- Not run, left to the next review: the whole suite of `packages/translate` (stopped by the reviewer soon after its start, the outcome being decided) and the rest of the §9.2 pre-merge gate.
- Probe at the public interface: 135 functions (aliasing and mutation, `let` assigned again, closures, shadowing, patterns, operands, `any` at typed places), extracted with `noUncheckedIndexedAccess` on and off, the emitted ones run in Node and in Lean. Only the forms above disagree. One was not judged: `valuesName`, whose `join` is an external that Lean does not evaluate.
- Mutations (independent): 26, 23 killed. 3 survivors, equivalent: `Object.values` of any operand and any member in `yieldsUnknownElements` (7 further functions, all refused with the same code with both mutants applied), and the refusal of a pattern element ignored (its diagnostic is recorded already).
- Deviations of the implementer: accepted (`touches` amended by the claim; `unknownItem` moved from `TSL-E108` to `TSL-E512`, still refused). baseline-only: not judged.

### 2026-12-26T04:07Z · wf184-impl-T-P6-215 · in-progress → review (both findings fixed)
- Did (1ee9d41ed):
  - **A stated list type.** `unprovenClaim` (`packages/front/src/lower/stmt.ts`) admits a declaration only where it states no more than the value is lowered as: `unknown` for either carrier, a list of `unknown` values for such a list. Every other type stated for a value the checker types `any` is `TSL-E100`. Its comment says so.
  - **Rows.** 14 refused forms in the front fixture (`items*`): the forms of the finding, and the `let`, a name in a callback, the arm of a `?:`, after a nil test, an element of an inner list, an element of a kept list, and `unknown[][]` stated for the list itself. 6 proven forms in the translate fixture, each on every value of `VALUES`, in Node and in Lean, with `noUncheckedIndexedAccess` on and off: the four of the finding (`listStated`, `listStatedLet` with a second assignment, `listStatedPattern`, `innerStated`), and `innerStatedPattern`, `innerStatedOfName`.
- Neighbours probed (scratch, extraction and translation, the condition before and after): 35 unproven forms, all refused, and 12 proven ones, all emitted. Besides the rows: `ReadonlyArray<unknown>`, parentheses, `!`, `satisfies`, `?? []`, a `for (;;)` initialiser, `Object.values(v)[0]`, an object pattern (`TSL-E100`, all the same function); the parameter of a callback stated `unknown[]` (`TSL-E305`) or `string` (`TSL-E512`), `v[0] as unknown[]` (`TSL-E101`), the result of an arrow (`TSL-E512`): refused before this change too, by their own rules.
- Acceptance:
  - `npx vitest run packages/front/test/element-of-narrowed-unknown.test.ts packages/translate/test/element-of-narrowed-unknown.test.ts` → exit 0, 74 passed
  - `gen-tsir-goldens.mjs --check` → exit 0, 53 byte-identical; `gen-corpus-lean.mjs --check` → exit 0, 158 byte-identical
  - `pnpm check`: deferred to the sentinel (§9.2)
- Tests, exit 0 each: the test files of the branch's diff and the front tests that name `lower/stmt` (16 files, 356 passed); `tests/*guard*.test.ts packages/*/test/*guard*.test.ts` (267 passed); `verify.test.ts -t "exits 0, writes a schema-valid report"`. The whole package suites: not run, the reviewer's (§9.2).
- Gates, exit 0 each: `pnpm typecheck:packages`; `check-front-hygiene.mjs`; `check-plan.mjs`; `check-plan.mjs --touches-diff T-P6-215` (37 paths, all inside); `gen-loop-examples.mjs --check`; check-steps 71-tsir-determinism, 71-census-freshness, 72, 73, 74; `drt-mutation.mjs --check-fresh`; `tsl-census.mjs --corpus generality --check`. The static steps of §9.2 rule 3 → exit 3, their pass.
- Tree: 05deca1f372fcda1ee063c5e26d2f62a81ccdf8c (code commit; this entry is the next one); merge base af8113fb4. Not rebased: `main` has gained 9 commits, T-P6-226 among them, which shares `fixtures/README.md` and `vitest.config.ts` with this branch; `git merge-tree` against `main` is clean. Nothing above was run on the merged tree.
- Mutations of the condition (hand-applied, the two acceptance files): 4, 4 killed.
  - the former condition put back (`isCarrierType(type)` alone) → front `itemsWhole` and 12 more `items*` rows (all but `itemsOfItems`)
  - the list arm dropped → translate, both Lean rows tests (the proven forms are refused)
  - the `unknown` arm dropped → translate, both Lean rows tests
  - a list admitted at any stated type → front `itemsOfItems`, `statedList`, `statedPattern`
- Regenerated artifacts: unchanged by this commit.
- Flakes: none. Baseline-only: not judged (no full check).
- Deviations: none. Open: none.

### 2026-12-26T04:57Z · wf184-rev-T-P6-215 · review → done (approved)
- Reviewed on the tree rebased onto 793783fe8 (clean, T-P6-226 included). Both findings of the last review are closed:
  - [x] `unprovenClaim` admits `unknown` for either carrier, and a list of `unknown` values only for a value lowered as one. That is the general rule, and its comment says it.
  - [x] The rows exist and kill the former condition (13 rows of 14; `itemsOfItems` is killed by "a list admitted at any stated type").
- Added by the reviewer (§9.2 rule 2), 1180d6960: the row `boundNoType` in the front test and its fixture. An element proved a type the model does not have (`symbol`) and bound at a stated `{}` is proven, and the name holds the carrier. No test of the task pinned that only the refusal of `any` counts. Kills: `!isAnyRefusal(value)` → `!("code" in value)`.
- Probe at the public interface, `noUncheckedIndexedAccess` on and off: 28 unproven forms (nil unions, a list in a list, a field, `||`, `&&`, assignment, `let` assigned again, an arrow's result, a computed index, mixed arms, `as`, patterns), all refused; 8 proven forms (an alias, a field, `filter`, `Object.values`, an arm with `[]`, a name of the list, an item tested in a loop), all emitted, each judged on every value in Node and in Lean, both flags: agree.
- Mutations (independent, the two acceptance files): 10, 7 killed, 1 killed by the added row, 2 equivalent: the carrier test of `init` dropped (a value the checker types `any` that is no carrier is refused with the same code and place: 9 further functions), and the diagnostic not recorded (`mapType` records it already: the diagnostics are the same over 23 functions).
- Commands on the final tree, exit 0 unless stated:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate`: 311 files, 4263 passed, RECORDED 7c4e12c6cd1d1f1d (the two acceptance files are in the two suites)
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front`: exit 1, 10774 passed, 5 failed, all time-outs (30 s) of `panic-survivors.test.ts`; see *Flakes*
  - `pnpm typecheck:packages`; `check-front-hygiene.mjs`; `check-plan.mjs`; `check-plan.mjs --touches-diff T-P6-215` (37 paths, all inside); `gen-tsir-goldens.mjs --check` (53); `gen-corpus-lean.mjs --check` (158); `gen-loop-examples.mjs --check`; `drt-mutation.mjs --check-fresh`; `tsl-census.mjs --corpus generality --check`; check-steps 71-tsir-determinism, 71-census-freshness, 72, 73
  - the static steps of §9.2 rule 3 → exit 3, their pass; `tests/*guard*.test.ts packages/*/test/*guard*.test.ts`; `verify.test.ts -t "exits 0, writes a schema-valid report"`
  - `vitest-projects`, `spread-calls`, `mutation-scope`, `t-p5-08-adapter-boundary`, `version`, `form-migration`, `sourcemap`, `adapter-effect`: exit 1, 311 passed, 1 time-out; see *Flakes*
  - `pnpm check`: deferred to the sentinel (§9.2)
- Flakes (§11.10), each file run again alone once, exit 0:
  - `packages/front/test/panic-survivors.test.ts`, the four tests of "a panic in the type collection" and "a generic panic reading one port": time-outs of 30 s in the suite at load 98 to 122; alone 34 passed, load 98 to 76.
  - `packages/front/test/adapter-effect.test.ts`, "agrees on errorCode, isAllow, missingAttribute and stampSubjectId": `lake` killed after 200 s at load 112; alone 62 passed, load 110 to 107.
- R4: goldens and corpus byte-identical, the generality census fresh, the digest test passes: nothing to regenerate. Tracker diff of the branch: empty.
- Deviations of the implementer: none claimed, none found. baseline-only: no full check was run.
- hub `packages/front/src/lower/expr.ts`: conflict with T-P6-218 (in progress, taken over by wf186-impl-T-P6-218), which merges second and resolves it when it rebases.
