---
id: T-P6-160
title: "Records with no tag (tempo's `FormatStyleObj`) map to a type, not `TSL-E103`"
phase: P6
lane: front
status: review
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
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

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
