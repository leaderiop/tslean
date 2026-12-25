---
id: T-P6-173
title: "`Array.isArray(xs[0]) ? xs[0].length : 0` over `unknown[]`, and the same over a tuple member of type `unknown`, is refused TSL-E100"
phase: P6
lane: front
status: review
owner: wf161-impl-T-P6-173
claimed_at: 2026-12-25T04:03Z
size: S
priority: normal
depends_on: [T-P6-149]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/unknown-element-is-array.test.ts"
  - "packages/front/test/fixtures/unknown-element-is-array/**"
  - "packages/translate/test/unknown-tuple-member-narrowing.test.ts"
  - "packages/translate/test/fixtures/unknown-tuple-member-narrowing/**"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/unknown-holder-panic/input.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-173 — `Array.isArray` narrows an element of `unknown` values where it is read

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf153-impl-T-P6-149`, who met it in the fixture of T-P6-149.

## Goal
An element of `unknown[]`, and a tuple member of type `unknown`, tested by `Array.isArray` and read in place, lowers as a list of `unknown` values, as a parameter and a record field do.

## Why
The checker types the narrowed read `any[]`. The front end knows it for a local and for a field of a record (`yieldsUnknownElements`, `carrierFieldDeclared`), not for an index read. Measured on the branch of T-P6-149:

```ts
export function inPlaceTuple(t: [unknown, string]): number { return Array.isArray(t[0]) ? t[0].length : -1 } // refused TSL-E100
export function inPlaceArray(xs: unknown[]): number { return Array.isArray(xs[0]) ? xs[0].length : -1 }       // refused TSL-E100
export function param(x: unknown): number { return Array.isArray(x) ? x.length : -1 }                          // extracted
export function field(h: { readonly v: unknown }): number { return Array.isArray(h.v) ? h.v.length : -1 }      // extracted
```

The refusal is loud and located. The translator already has the emission: a user predicate `v is unknown[]` on the same read is emitted (`isList` in the fixture of T-P6-149).

## Read first
- `yieldsUnknownElements`, `carrierFieldDeclared` and the narrowing of a field to `any[]` in `packages/front/src/lower/expr.ts`; T-P0-45, T-P0-79, T-P6-100, T-P6-149

## Instructions
1. Record both functions red.
2. Type the narrowed read as a list of `unknown` values when the declared type of the element, or of the member at a literal index, is `unknown`. An element declared `any` stays refused.
3. Add rows to the fixture of T-P6-149 for the emission: Node against the real Lean compiler.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/unknown-element-is-array.test.ts packages/translate/test/unknown-tuple-member-narrowing.test.ts` → exit 0, with rows for an element declared `any` that stays refused
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
- [x] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- A computed tuple index; the emission in `packages/translate/src/`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T04:57Z · wf161-impl-T-P6-173 · in-progress → review
- Did: `packages/front/src/lower/expr.ts`: `narrowedUnknownElement` (helpers `arrayElementType`, `tupleMemberType`) recognises an index read the checker narrowed to `any[]` whose element is declared `unknown` (an array's element, or a tuple member at a numeric literal). `lowerElementAccess` types that read as a list of `unknown`, and `yieldsUnknownElements` answers yes for it, so `for…of` and unannotated callbacks over it bind the carrier. No translator change. New front test and fixture; 21 constants added to the fixture of T-P6-149; three declarations added to the `unknown-holder-panic` sweep fixture.
- Red first: on the unchanged `expr.ts`, both functions of the task (and the other in-place rows then in `input.ts`) were refused TSL-E100.
- Acceptance:
  - `npx vitest run packages/front/test/unknown-element-is-array.test.ts packages/translate/test/unknown-tuple-member-narrowing.test.ts` → exit 0 (last run inside the 8-file run below); Node against real Lean, 61 guards, and the two new failing constants (`LIE_ARR_STR`, `LIE_ELEMENT_ABSENT`) are rejected by Lean unchecked
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 53 byte-identical
  - `pnpm check` → deferred to the sentinel (§9.2)
- Gates on the rebased tree: 8 files with `lower-panic`, `lower-panic-fixtures`, `unknown-holder-records`, `unknown-inspection`, `mutation-guard-census`, `front-hygiene` → exit 0, 1088 passed; `pnpm typecheck:packages`, `check-front-hygiene`, `gen-corpus-lean --check` (158), `gen-loop-examples --check`, the static steps of §9.2 rule 3, step 71-census-freshness, `check-plan --touches-diff T-P6-173` → exit 0 each.
- Gates run only before the rebase and before the last refactoring of the rule: the source guards (`tests/*guard*`, `packages/*/test/*guard*`), `vitest-projects` and the other `unknown-*` tests, all green in a 31-file run that exited 1 on two tests of `lower-panic.test.ts` (reads not each in a `certain`, and not reached by the sweep; fixed in the second commit); steps 71-tsir-determinism and 73-assumptions → exit 0.
- Probes: 9 mutants of the rule, 9 killed by `unknown-element-is-array.test.ts`:
  - no wiring at the read → the 11 in-place rows; no wiring in `yieldsUnknownElements` → `callback`, `callbackParen`, `loop`
  - any item type → `typedElements`; absent item accepted → the in-place rows; first argument of any generic → `mapElement`, `secondMember`
  - any declared element → `objectElement`; tuple at any key → `stringKey`; no tuple → `inPlaceTuple`; no array receiver → `inPlaceArray`
  - `receiver === undefined` is not mutated: a type guard on a lost checker read.
- Hub: `packages/front/src/lower/expr.ts`: clean against `tsl/T-P6-160-untagged-records` (`git merge-tree` exit 0).
- Regenerated artifacts: unchanged.
- Flakes: none.
- Deviations: (1) touches +2 by plan commit 8240f3aa9 (the contained-panic sweep must reach each new checker read). (2) An unlimited-sample panic sweep (`PANIC_SAMPLES=100000`) of `unknown-holder-panic` was stopped unfinished after about 19 min; the default sweep is green.
- Open: the rows declared `any` are refused at their annotation already, so they do not exercise the `unknown` test of the rule; `objectElement` does. With `noUncheckedIndexedAccess` off, an array element read this way is refused TSL-E246, as the `typeof` form is; a tuple member is extracted. A key of a `Record<string, unknown>` narrowed in place is not covered by this rule.
- Next: review under §9.2.
