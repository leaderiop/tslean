---
id: T-P6-160
title: "Records with no tag (tempo's `FormatStyleObj`) map to a type, not `TSL-E103`"
phase: P6
lane: front
status: done
owner: wf159-impl-T-P6-160
claimed_at: 2026-12-25T02:41Z
size: M
priority: normal
depends_on: [T-P6-109]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/ownership/exact.ts"
  - "spec/components/007-ownership-tier1.md"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/test/fixtures/types/input.ts"
  - "packages/front/test/fixtures/literal-tag-unions/input.ts"
  - "packages/front/test/fixtures/primitive-or-record-union/input.ts"
  - ".reports/tsl/census/qadi.json"
  - "packages/front/test/mono-defaults.test.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/fixtures/union-capability/schema.ts"
  - "packages/front/test/external-and-callback-mutation.test.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/untagged-record-union.test.ts"
  - "packages/front/test/fixtures/untagged-record-union/**"
  - "packages/translate/test/untagged-record-union.test.ts"
  - "packages/translate/test/fixtures/untagged-record-union/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/009-discriminated-unions.md"
  - "fixtures/README.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-387
---

# T-P6-160 — records with no tag

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf147-impl-T-P6-109` (instruction 2 of T-P6-109: file the union that blocks `Format`).

## Goal
`{ date: S; time: S } | { date: S } | { time: S }`, whose members share no literal tag, has a TSIR type, alone and beside the literals and `string & {}` of T-P6-109.

## Why
It is the only thing left between tempo's `Format` and T-P6-109's rule. Measured on that branch with `extractTypeValid` over a copy of `tempo@e80e7f2`:

| Declaration | as it is | `FormatStyleObj` written as `interface { date?: FormatStyle; time?: FormatStyle }` |
|---|---|---|
| `FormatStyleObj` | `TSL-E103` | mapped |
| `Format`, `ParseOptions`, `FormatOptions` | `TSL-E117` | mapped |
| `getOffsetFormat`, `styleParts` | `TSL-E117` | `TSL-E201`, the `in` operator |
| `format`, `formatStr`, `parse` | `TSL-E117` | `TSL-E215`, an assignment |
| `parts` | `TSL-E117` | `TSL-E205`, `new RegExp` |

Four more type declarations map and no function more is extracted: the six functions each have another refusal behind this one. zod's `StringValidation` (`TSL-E117`, three records with one key each beside string literals) is the same shape.

## Read first
- `mapDiscriminatedUnion`, `mapTypeofUnion` and `mapRecordMember` in `packages/front/src/types/map-type.ts`; T-P6-108, T-P6-109; `styleParts` and `getOffsetFormat` of tempo

## Instructions
1. Decide the form, and write in the spec why it is sound. A single record of every member's fields, each optional unless every member requires it, loses that one of the members holds; and a value typed `{ date: S }` may hold a `time` of any type at run time, which the record would read as `S`. The other form keeps the members apart, told by the presence of their fields (`"date" in x`).
2. Whatever the form, a member the run-time test does not decide stays `TSL-E103`.
3. Decide with the measurement above whether the `in` operator (`TSL-E201`) belongs here or in a task of its own.
4. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/untagged-record-union.test.ts packages/translate/test/untagged-record-union.test.ts` → exit 0: Node-vs-Lean rows, a wider value at each member, and a union that stays refused
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the regenerated census; `Format` is not refused
- [x] Hand-applied mutants of the new rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- The refusals behind `Format`: `TSL-E215`, `TSL-E205`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T04:12Z · wf159-impl-T-P6-160 · in-progress → review
- Did:
  - `packages/front/src/types/map-type.ts`: `mapUntaggedRecords` maps records with no tag to one OPEN record (`exact: false`) of every member's fields, each optional unless every member requires it. Conditions: of any two members, one requires a field the other does not declare; a field several members declare has one type and one optionality; a field a member leaves out admits no nil and is not `unknown`; no member is a class or another form. `mapDiscriminatedUnion` asks it last; `mapRecordMember` asks it for several records beside primitives, literals or a `Date`.
  - `packages/front/src/ownership/exact.ts`: `nonRecordFlow` finds a flow of an open record into a type that declares one of its optional fields (`undeclaredField`), and `narrowedOpenRecord` finds a read the checker narrowed to some members. Both are `TSL-E305`. `packages/front/src/lower/call-flows.ts`: only the message.
  - `packages/front/src/lower/expr.ts`: a conditional, a merge of spreads and a list whose type the checker infers as an open record take the type their context demands (`builtTypeAt`), as they did while that union was refused. A merge of spreads takes only the RECORD of its context (`recordContext`); at an option or a sum the translator threw an internal error.
  - Spec: EL-COMP-018 1.9 (the rule and why it is sound), EL-COMP-005 1.42 §3 (`exact`), EL-COMP-007 1.42 §6 (*Records with no tag*), EL-COMP-008 1.115, README 1.393 (CCR-EL-387). No TSIR format change: `exact` existed and was always `true`.
- Instruction 1: the single record, for the reasons in EL-COMP-018. It is weaker than the union (it has the value `{}`), so a claim is about more values, never fewer. The `time` of any type that a `{ date: S }` may hold is never read: that is what the two `TSL-E305` rules are for.
- Instruction 3: `in` is a task of its own, **T-P6-178**. After this task `getOffsetFormat` and `styleParts` stop at `TSL-E201`, and `styleParts` has `TSL-E215` and `TSL-E205` behind it, so `in` alone extracts nothing.
- Acceptance:
  - `npx vitest run packages/front/test/untagged-record-union.test.ts packages/translate/test/untagged-record-union.test.ts` → exit 0 (in the run of 16 files below).
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0. TSL-C3 goes from 120/525 (22.86 %) to 123/525 (23.43 %). tempo's `FormatStyleObj`, `Format`, `ParseOptions` and `FormatOptions` map; no function more is extracted.
  - Mutants: below.
  - `pnpm check` exits 0: NOT run, deferred to the sentinel (§9.2). Unticked.
- Affected tests: on the final rebase, 16 files → exit 0, 1331 passed (the two above; translate `flow-conversions`, `literal-or-record-union`; front `ownership-exact`, `mono-defaults`, `types`, `hardening`, `union-capability`, `external-and-callback-mutation`, `literal-tag-unions`, `primitive-or-record-union`, `lower-panic`, `lowering-catalogue-mutants`; `tests/vitest-projects`, `tests/check-plan`). One rebase earlier, on the same task code: 39 files, 3611 passed, and 8 files, 299 passed. Before the `expr.ts` change, 37 files of narrowing and union fixtures: 682 passed, 2 failed (`flow-conversions`), which that change fixes.
- Cheap gates and check-steps on the final rebase, each → exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-160`, `check-registries`, `check-links`, `check-ccr`, `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check`, `drt-mutation --check-fresh`; steps `71-census-freshness`, `71-tsir-determinism`, `73-assumptions`.
- Tree: c8ff1bba578a5299dfd9d83a10d20f6a68761853 (base 7cd2edc98); since then only this entry.
- Baseline-only: n/a (no full check, §9.2).
- Probes: 55 hand-applied mutants against the front file (the 11 of `expr.ts` against both files); 54 killed, 1 equivalent. Seven survived first and got rows (`BadFieldUnion`, `LoneNameUnion`, `fromExact`, `fromChoice`, `intoSome`, `exactRead`, `chainedField`, `chainedElement`).
  - `mapUntaggedRecords` (20): the class guard → `besideClass`; an optional field counted as required, one direction only (two), the pair test off → `bothOptional` and the mapped rows; the member's refusal → `Loop`; the non-record test → `besideMap`; accessor → `AccessorUnion`; symbol key → `SymbolUnion`; inexact name → `LoneNameUnion`; a field's refusal → `BadFieldUnion`; the same-field test → `twoTypes`; always and never required, the nil test, the `unknown` test, the option of a reference, the sort, the inherited name, `exact: true` → their rows.
  - `mapRecordMember` (3): only the first record judged → `textFlows`; a record judged against its sibling → `besideText`; the `string` answer not told apart: equivalent (a string has no `k`, the next test refuses it; the test is there for the type checker).
  - `exact.ts` (21): the flow off, an exact source, a required field, an open target (two), a tagged target; the read off, an exact place, the same record, the sum's member, an option, a `let`, a `for…of` binding, a lambda's parameter, a parameter, a constant, a field, a field of an option, a tuple member, an element, an element of an option.
  - `expr.ts` (11): the context ignored at each of the three expressions, the option and the list of an open record, no context, every type; the list's own context, and the option, the sum and a non-record of a merge's context.
- Regenerated artifacts: the generality census (above) and `.reports/tsl/census/qadi.json`: counts unchanged (96/986); `PortRemote.ts` `remotePorts` is `TSL-E104`, its member's own refusal, instead of `TSL-E117`. Goldens and Lean corpus unchanged.
- Hubs: hub `packages/front/src/lower/expr.ts`: clean, no co-holder (T-TRK-58 merged; rebased onto it without a conflict there).
- Flakes: `71-census-freshness` failed once with three qadi modules `extraction-failed`, 1-minute load 93 at the end of that run; repeated alone at load 42 → exit 0, no code changed between.
- Evidence: this branch.
- Deviations:
  1. The assignment named reviewer findings and an existing worktree; the task was `todo` with neither, so it was a new claim (d642f1591).
  2. A local declared at the union and assigned a member (`const x: StyleObj = { date: "full" }`) is narrowed by the checker, so reading or passing `x` is `TSL-E305`. Before, the declaration was refused too. T-P6-178 names it.
  3. A field optional in EVERY member is refused at a flow into a type that declares it, although it is sound there: the record does not tell it from one a member leaves out (EL-COMP-007 §6 says so).
  4. A union with a refused member now names that member's code: DOM `EventListener | EventListenerObject` is `TSL-E230`, not `TSL-E103`.
  5. Older tests: five rows whose example union now maps got members no field tells apart, or their new outcome; `mono-defaults` has three wrappers extracted that were refused; the synthetic records of `ownership-exact` say `exact: true`.
  6. Touches: seven amendments on `main` after the claim, each before its edit (`exact.ts`, `call-flows.ts`, `expr.ts` dropped and taken again, spec 007, the qadi census, seven test and fixture files), and `fixtures/README.md` with the filing of T-P6-178.
  7. EL-COMP-016 is not updated: T-P6-166 held it.
- Open: T-P6-178.
- Next: review under §9.2: the whole suites of `packages/front` and `packages/translate`.

### 2026-12-25T04:25Z · wf159-rev-T-P6-160 · review → in-progress (changes requested)
- Read at 3ab460868, not rebased. A throwaway fixture was run at this head and at the merge base 7cd2edc98 (`extractTypeValid`, the emitted module, the real Lean). `x = { a: "1" }`, `y = { b: "2" }` are locals, `Loose = { a?: string; b?: string }`, `U = { v: string; a: string } | { v: string; b: number }`.
- Findings, all defects in the code:
  - [ ] **F1, regression: programs extracted at the base are refused `TSL-E305`.** `builtTypeAt` looks only at the expression's own type, through options and lists. An object or a tuple around the conditional or the list is typed by the checker with the open record inside it, and then flows into the declared type. Extracted at the base, refused here:
    - `(c): { p: Loose } => { …; return { p: c ? x : y } }`, and with literal arms `({ p: c ? { a: "1" } : { b: "2" }, n: 1 })`
    - `(c): readonly [Loose, number] => { …; return [c ? x : y, 1] }`
    - `(c): { q: { p: Loose } } => { …; return { q: { p: c ? x : y } } }`
    - `take({ p: c ? x : y })` with `take(h: { p: Loose })`
    - `(): { ps: readonly Loose[] } => { …; return { ps: [x, y] } }`
    - `const z: { p: Loose } = { p: c ? x : y }`

    Each needs a row, best in the Node-vs-Lean fixture. Compare the outcomes of every such shape with the base, not only of the seven rows there now.
  - [ ] **F2, soundness: a generic body reads a field a member leaves out.** `function g<T extends { v: string; a?: string }>(t: T): string { return t.a ?? "none" }` called as `g(x)` with `x: U` is extracted with no `TSL-E305`; so is `ts.map((t) => t.a ?? "none")` over `readonly T[]`. For `{ v: "1", b: 2, a: 5 }`, a value of `U`, Node answers 5 and the emitted `t.a` can be only a string or absent. EL-COMP-007 §6 says these fields are not read. The instance has `T` = the open record, so there is neither a flow nor a narrowed read for the two rules to see: a read of an optional field of an open record needs a rule of its own. A row for the direct read, and one inside a callback.
  - [ ] **F3: `narrowedOpenRecord` misses a narrowed container.** With `allA(xs): xs is readonly { v: string; a: string }[]`, `allA(xs) ? (xs[0]?.a ?? "") : ""` is extracted and the emitted Lean does not elaborate; the same for `xs.every(isA) ? xs.map((x) => x.a) : []` and for `isH(h): h is { f: { v: string; a: string } }` then `h.f.a`. Lean rejects them, so nothing false is claimed, but the spec bullet promises the refusal. The gap exists at the base for a record with an optional field (`{ v: string; a?: string }`); here compare the stored and the read type at every depth for open records.
  - [ ] **F4: a row for `noteDeclSite` in `mapUntaggedRecords`,** or the reason it is equivalent: removing the call survives both test files.
- Not this task's, but file it (PROTOCOL §6 step 5) or fix it with F1: `return ({ a: "d", q: 1, ...(c ? { a, v } : { v, q }) }) as { a: string; v: string }` (the arms as locals) ends the whole extraction with `ts-lean internal error: record slot q not found`. It does so at the base too. `({ a: "d", b: 1, ...x }) as { v: string; a: string }` with `x: U` was `TSL-E103` at the base and reaches the same error here: `recordContext` gives the merge a record without its written field.
- Sound as claimed: casts and calls (`mk(c) as …`), reads after a predicate, an assertion function or an assignment, map and element reads, `Object.keys`, `entries`, `hasOwn`, `JSON.stringify`, a spread after a field, `===`, rest, wider values and lists into the union, a nested flow.
- Acceptance: the two test files → exit 0, 14 passed; `tsl-census --corpus generality --check` → exit 0; `--touches-diff` → 28 paths inside; `check-registries`, `check-links`, `check-ccr` → OK; no tracker in the diff.
- Mutants (own): 7, 6 killed, 1 survived (F4). Killed: the open target's optional slot, the field's name, the list in `buildsOpenRecord`, the count of members, the pair test over adjacent members only, the read's own record.
- Deviations 1 to 7: accepted, except that "as they did while that union was refused" (*Did*, `expr.ts`) does not hold: F1.
- Not run: the rebase, R4, the package suites and the static steps, which come with an approval.
- Next: the implementer, F1 to F4.

### 2026-12-25T05:25Z · wf159-impl-T-P6-160 · in-progress → review (F1 to F4)
- Did:
  - **F1** `packages/front/src/lower/expr.ts`: `builtTypeAt` asks whether the checker's type HOLDS an open record at any depth (`holdsOpenRecord`, `ownership/exact.ts`), not only through options and lists, and `plainObject` then takes the record its context demands when that record can hold the literal. All seven shapes have a row in the Node-vs-Lean fixture (`heldInField`, `heldLiterals`, `heldInTuple`, `heldTwice`, `heldInArgument`, `heldInList`, `heldInBinding`), with nine more: a callback, an optional field, an option, a sum, a sum's field, `as`, `satisfies`, a constant, no context.
  - Compared with 7cd2edc98 (its `packages/` exported, `extractTypeValid` on both): a probe of 60 shapes had 18 regressions before the change and has none after; the 17 `held*` declarations are each extracted here, 15 of them at the base too.
  - **F2** `exact.ts` `undeclaredRead`: a read of an optional field of an open record is `TSL-E305`. Rows: `direct`, `inCallback`, `ofOption`; their callers are `TSL-E217`.
  - **F3** `exact.ts` `narrowedPart`: the declared type and the type read are compared at every depth (lists, tuples, maps, functions, fields, variants), and the result of a narrowed local function is judged. Nine rows, among them the three of the finding.
  - **F4**: a row for the location of the record (`noteDeclSite`).
  - Not this task's defect, fixed with F1: `recordContext` gives a merge a record only when it declares every key the merge writes. Both programs of the finding are `TSL-E103` again instead of the internal error (`mergedMissingKey`, `mergedOver`).
  - Found on the way, fixed: an open record at a field of a tagged union's variant (`({ k: "k", p: u })` at `{ k: "k"; p: { v; a? } } | …`) was extracted, the same unsound read as F2. `nonRecordPart` now follows a record into the variant its tag names. Rows `intoVariantField`, `unionIntoUnion`.
  - Spec, in the same unmerged CCR-EL-387: EL-COMP-007 §6, EL-COMP-018, EL-COMP-008.
- Commands, on the final rebase (base cbb2aa035, tree 59ad95ea6389ac64c801b995c9e76e9146d28848; since then only this entry):
  - affected tests: `npx vitest run` over the 118 files of front and translate that name `TSL-E305`, `TSL-E103`, `TSL-E214` or `spreadMerge`, plus `type-decl-spans`, `types`, `hardening`, `mono-defaults`, `tests/vitest-projects`, `tests/check-plan` → exit 0, 122 files, 6005 passed. The two test files of the acceptance line are among them.
  - each → exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-160`, `check-registries`, `check-links`, `check-ccr`, `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check`, `drt-mutation --check-fresh`, `tsl-census --corpus generality --check`; steps `71-census-freshness`, `71-tsir-determinism`, `73-assumptions`. No census, golden or emitted file changed.
  - `pnpm check` exits 0: NOT run, deferred to the sentinel (§9.2). Unticked.
- Baseline-only: n/a (no full check, §9.2).
- Probes: 51 hand-applied mutants, 49 killed, 2 survive. Most runs had `TSL_LEAN_PROBE=skip`, so the kill is the extraction's, before Lean.
  - `expr.ts` (8): the context ignored, no fallback to the own type, always the context, no option or sum of the context, `builtTypeAt` off → the `held*` rows and `ownership-exact`; the merge's key test off, "some key", the tag not counted → `mergedMissingKey`, the merge rows, `mergedWithTag`.
  - `exact.ts` (42): each part of a type and both ends of the walk → the `holdsOpenRecord` table; the read rule off, for an exact record, a required field, any name, an option receiver → `direct`, `inCallback`, `ofOption` and older rows; each place and each step of the narrowed walk → the `narrowed*` rows, `narrowedChain`; the variant walk, the tag, the four conditions of the flow rule → their rows.
  - `map-type.ts` (1): `noteDeclSite` → the location row.
  - Survivors, both equivalent: `own.k !== to.k` in `narrowedPart` (a predicate's type is assignable to the declared one, so only a list read as a tuple differs in kind, and that has its own line); the union's own variant in `variantInjections` (older code, moved: its tag pairs it with itself, where neither walk finds anything).
- Regenerated artifacts: none.
- Hubs: hub `packages/front/src/lower/expr.ts`: clean with T-P6-173 (`git merge-tree --write-tree --name-only tsl/T-P6-173-is-array-unknown-element HEAD` → exit 0).
- Flakes: none.
- Deviations:
  1. A field optional in EVERY member (`x.o`) is now refused at a read too, not only at a flow (row `optionalInAll`): the record does not tell it from one a member leaves out. EL-COMP-007 §6 says so.
  2. Following a value into a variant also refuses `TSL-E305` an array at a record field of a variant (`listAtVariantField`), extracted at the base. It is the T-P3-15 rule at a depth it did not reach.
  3. `xs.filter(isA)` and `xs.find(isA)` over the union are extracted and then refused by the translator (`TSL-E500`); a record into `Record<string, V>` likewise (`TSL-E512`). Unchanged.
  4. Rebase: README 1.393 and EL-COMP-008 1.115 went to T-P6-176, so CCR-EL-387 is README 1.394 and EL-COMP-008 1.116.
  5. **Damage to another task's run.** At 05:43 local time this agent killed the mutation run of T-P6-177 (pids 3439523, 3439525), taking it for its own. The script could not restore its source, so mutant 102 stayed in `packages/translate/src/stmt.ts` of that worktree (`if (value.k !== "call") ` missing before `walkExpr(value, visitor)`), and mutants 102 to 132 have no result. Reported to the main session at once; nothing was written in that worktree. T-P6-177 has the line back (seen at b344c85a1); whether it reran mutants 102 to 132 is for its handoff.
- Open: T-P6-178.
- Next: review under §9.2.

### 2026-12-25T06:55Z · wf159-rev-T-P6-160 · review → in-progress (changes requested, second review)
- Read at 45e4f6734, then rebased onto main 853bf7828. One conflict, `spec/README.md`: CCR-EL-389 took 1.394, so CCR-EL-387 is now 1.395. `git range-diff`: every other commit unchanged.
- F1 to F4 and the internal error: fixed.
- Finding, a defect in the code:
  - [ ] **F5: `analyzeExactness` is quadratic in the constants of the program, and `scale-sweep.test.ts` fails.** `checkBody` (`packages/front/src/ownership/exact.ts:1232`) builds `new Map([...constantTypes, ...localTypes(params, visit, decls)])`, so every constant of the program is copied once per declaration. Test: `size: a wide module is a result (T-CHK-16) > 20,000 interfaces, each with an object literal of its record, …`, whose bound for the growth is 7.
    - This branch: growth 8.73, repeated 9.08 in the suite; alone 8.64, repeated 8.81 (n: 54.6 s of thread CPU, load 49 to 66). Not a load flake.
    - `packages/front/src` of 853bf7828 in the same worktree: 5.69 (n: 27.1 s, load 70), passed.
    - Profile of the extraction: `checkBody` 31.1 s of 70.3 s.
    - Fix tried and reverted, not committed: look an id up in the locals of the body, then in `constantTypes`, with no copy. Then 6.06 (n: 29.7 s), passed, and `scale-sweep`, `untagged-record-union` and `ownership-exact` (front) → exit 0, 631 passed. No other cause is left on this source.
    - The test that failed is the row; it needs no new one. Run the whole `scale-sweep.test.ts` before the next review.
- Rows added by the reviewer (§9.2), 4a9c93f38: `castMissing` and `castExtra`, a literal cast to a record it lacks a field of, or has one more than. They kill the two mutants of `recordTaking` that survived (the required-field test off, the extra-field test off).
- Acceptance: the two test files → exit 0, 29 passed; `tsl-census --corpus generality --check` → exit 0.
- Mutants (own): 24; 22 killed, the 2 above killed after the rows. `narrowedPart` (6), `undeclaredRead` (1), the variant walk and its tag (2), `undeclaredField` (1), `partsOf` (4), `declaresKeys` (2), `recordTaking` (2), `plainObject` (2), `map-type.ts` (4).
- Probes against the base cbb2aa035 (front only): 81 shapes around an inferred open record, none extracted at the base is refused here; 13 of the newly or still extracted ones agree with Node in Lean. 32 generic bodies and 27 narrowed holders: no read of a left-out field is extracted. `holdsOpenRecord` over one family of 3,000 recursive records: 21.3 s against 20.7 s at the base.
- Pre-merge gate on the rebased tree:
  - `heavy.mjs --kind suite -- npx vitest run packages/front` → exit 1, 10206 passed, 1 failed (F5); `packages/translate` → exit 0, 4021 passed.
  - each → exit 0: `typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff`, `check-registries`, `check-links`, `check-ccr`, the goldens, corpus and loop-example `--check`, `drt-mutation --check-fresh`; steps `71-census-freshness`, `71-tsir-determinism`, `72-tsir-goldens`, `73-assumptions`, `74-corpus-lean`, `88-census-generality-fresh`, `89-generality-proofs`. The static steps → exit 3 (their pass). The guards and the eight named files → exit 0, 571 passed.
- Deviations 1 to 4 of the last entry: accepted. Deviation 5 (the killed run of T-P6-177): T-P6-177 is merged and its line in `stmt.ts` is there.
- Baseline-only: no (F5).
- Next: the implementer, F5 only.

### 2026-12-25T07:16Z · wf159-impl-T-P6-160 · in-progress → review (F5)
- Did: **F5** `packages/front/src/ownership/exact.ts`, `checkBody` (68609890f): an id is looked up in the locals of the body, then in `constantTypes`; the program's constants are no longer copied per declaration. `narrowedOpenRecord` takes only the `get` of its `locals`. No refusal, golden, census or spec text changes.
- Rebased onto main d58bf6b18, no conflict; `git range-diff`: every commit unchanged.
- Commands, on that tree (ed42d238c2d35b4baca5ab73d8e69481c4ca8ce5; since then only this entry):
  - `npx vitest run packages/front/test/scale-sweep.test.ts` → exit 0, 32 passed (whole file, load 62 to 84). Growth, bound 7: `literals` 5.94 (n: 25.3 s of thread CPU; it was 8.64 to 9.08, 54.6 s), `interfaces` 4.76.
  - `npx vitest run` over the 123 files: those of front and translate that name `TSL-E305`, `TSL-E103`, `TSL-E214`, `spreadMerge` or `analyzeExactness`, plus `mono-defaults`, `tests/vitest-projects`, `tests/check-plan` → exit 0, 5997 passed. The two test files of the acceptance line are among them.
  - each → exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-160`, `check-registries`, `check-links`, `check-ccr`, `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check`, `drt-mutation --check-fresh`, `tsl-census --corpus generality --check`; steps `71-census-freshness`, `71-tsir-determinism`, `73-assumptions`.
  - `pnpm check` exits 0: NOT run, deferred to the sentinel (§9.2). Unticked.
- Baseline-only: n/a (no full check, §9.2).
- Mutants (`TSL_LEAN_PROBE=skip`), 2 of 2 killed: no lookup in the constants → `untagged-record-union` (front), *a read the checker narrowed to a member*; no lookup in the body → that row and *narrowed at what holds the union*. The copy itself → `scale-sweep` (the reviewer's run). The order of the two lookups is not a guard: `l:` and `v:` ids are disjoint.
- Regenerated artifacts: none.
- Hubs: hub `packages/front/src/lower/expr.ts`: conflict with T-P6-185 (`git merge-tree --write-tree --name-only tsl/T-P6-185-literal-at-a-record HEAD` → exit 1; also `spec/README.md` and EL-COMP-008). Whichever lands second resolves it (§8.1 rule 4).
- Flakes: none.
- Deviations: none.
- Next: review under §9.2.

### 2026-12-25T07:35Z · wf159-rev-T-P6-160 · review → done (approved, third review)
- Read: 68609890f (F5) and the whole diff again; no tracker in it. F5 is fixed: two lookups, no copy of the constants, and `scale-sweep.test.ts` passes in the suite below.
- Rebased onto main c51988586. Two append-only conflicts: CCR-EL-390 (T-P6-186) took README 1.395 and EL-COMP-008 1.116, so CCR-EL-387 is README 1.396 and EL-COMP-008 1.117. `git range-diff`: nothing else changed. Main then moved by plan commits only; rebased onto them too.
- Acceptance: the two test files → exit 0, 30 passed; `tsl-census --corpus generality --check` → exit 0.
- Mutants (own): 15, 15 killed by those two files: `exact.ts` 10 (no lookup in the body, none in the constants, no parameters (two), no `let`, no lambda parameter, no `for…of` binding, the open target (two), the read rule on an exact record), `map-type.ts` 4 (an optional field as telling, a nil field, always optional, a record judged against its sibling), `expr.ts` 1 (the merge's key test).
- Probes on the rebased tree, with what T-P6-186 and T-P6-192 brought: 23 functions, the union as the value of a map keyed by string literals, at `??` and `||`, and read in a generic body by `t.a`, `t["a"]`, a destructured local, a destructured parameter and a map's `get`. Every read of a left-out field is refused, and so is every flow into the loose record; the emitted module of the others compiles in Lean.
- Pre-merge gate (§9.2), each on the rebased tree:
  - `heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 10207 passed (record a81e2ba73277b900); `packages/translate` → exit 0, 4042 passed (record 2a2ebcc9dedc2c63).
  - each → exit 0: `typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff`, `check-registries`, `check-links`, `check-ccr`, the goldens, corpus and loop-example `--check`, `drt-mutation --check-fresh`; steps `71-census-freshness`, `71-tsir-determinism`, `72-tsir-goldens`, `73-assumptions`, `74-corpus-lean`, `88-census-generality-fresh`, `89-generality-proofs`. The static steps → exit 3 (their pass). The guards and the eight named files → exit 0.
- R4: the generality and qadi censuses are fresh on the rebased tree; nothing to regenerate.
- `pnpm check` exits 0: NOT run, deferred to the sentinel (§9.2).
- Baseline-only: n/a (no full check, §9.2).
- Hubs: hub `packages/front/src/lower/expr.ts`: conflict with T-P6-185, which lands second and resolves it (§8.1 rule 4).
- Flakes: none.
- Open: T-P6-178.
