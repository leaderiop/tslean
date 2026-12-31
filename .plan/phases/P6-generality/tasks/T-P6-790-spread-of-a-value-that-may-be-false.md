---
id: T-P6-790
title: "A literal that begins with the spread of a value that may be `false` (`{ ...(c && { s: \"t\" }), n }`) is accepted, and Lean rejects the module"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2026-12-31T19:31Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/expr/object.ts"
  - "packages/translate/src/expr/spread-update.ts"
  - "packages/translate/src/expr/spread-merge.ts"
  - "packages/translate/test/spread-behind-a-test.test.ts"
  - "packages/translate/test/fixtures/spread-behind-a-test/**"
  - "packages/translate/test/fixtures/conditional-spread-of-literals/refused.ts"
  - "packages/front/test/conditional-spread-of-literals.test.ts"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
  - "vitest.config.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/changes/CCR-EL-793.md"
  - "spec/components/016-construct-coverage.md"
  - "docs/unsupported-features.md"
  - "packages/front/test/fixtures/construct-coverage/rows/expressions.ts"
  - "packages/front/test/fixtures/construct-coverage/codes/translator.ts"
  - "packages/front/test/support/unsupported-page.ts"
  - "packages/translate/test/mutation-expr-s06.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-793
---

# T-P6-790 — A literal that begins with the spread of a value that may be `false` (`{ ...(c && { s: "t" }), n }`) is accepted, and Lean rejects the module

> **Filed 2026-12-31T19:31Z under PROTOCOL §16** (O5) by obj-O5, from the comparison of spread programs with Node that the coordinator asked for before the next slice.

## Goal
`...(a && b)` in an object literal has the value of Node in every position, and no accepted spread gives Lean that does not compile.

## Why
```ts
export const f = (k: number): string => { const o = { ...(k > 1 && { s: "t" }), n: k }; return `${o.n}/${o.s ?? "-"}` }
```
Lean: "`Shapes.Sum_boolean_record_…` is not a structure". The front end gives a `spreadUpdate` whose base is `boolean | record`, and `emitSpreadUpdate` writes a structure update of it. It refuses the spread of a tuple and of a tagged union, but not this one. After another property the front end refuses the same spread (TSL-E216). It is no wrong value: the build stops.

## Measured on main b87e53c69
- Two rounds of spread programs against Node: generic records, explicit `undefined` and `null`, order of evaluation with two errors, variants. No accepted function had another value than Node, nor another first error.
- Of 28 further programs with other values in that place (nil, text, list, tuple, map, set, function, error, instance, dictionary, union of records), only a base that may be `false` has the fault.
- The scan of `.plan/reports/P6-open-task-uses` has no row for it; a scan by syntax found no such spread in qadi, the vendored libraries, `fixtures/apps` and `fixtures/corpus`.

## Instructions
1. `...(a && b)` has the sources of `...(a ? b : {})` (`spreadSources`): a falsy value has no own properties.
2. `emitSpreadUpdate` refuses each other base that is no record, by one rule.

## Acceptance criteria
- [ ] a row for each position (first, last, between, alone, over an earlier field, under a later one, nested, twice), equal to Node and red on main
- [ ] a row for a condition that is `false`, `undefined`, `null`, 0, NaN and "", and for which error is thrown first
- [ ] a base that may be no record and is not written as `a && b` is refused by its code
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T19:31Z · obj-O5 · filed and claimed
- Branch `tsl/T-P6-790`, from main.

### 2026-12-31T19:36Z · obj-O5 · modelled, not refused; touches
- By word of the coordinator the form is modelled. The rule is in the front end, which has the source of a conditional already.
- `packages/front/src/lower/expr/object.ts` is shared with T-P6-330, which changes one import and one message in `collectSources`; this task changes `spreadSources`. a868d9042a7000864 knows it; the second one to land rebases.
- `conditional-spread-of-literals` keeps the form as refused (`andThen`); the row moves. Reviewer: a4acaf9379d5cf3d7.
- `spread-merge.ts`: the review found that the checker takes `t && b` for a `b` where `t` is of a type parameter. A key that the literal must have and that a falsy `t` leaves out is refused there; it was an internal error.

### 2026-12-31T20:32Z · obj-O5 · touches after review: the coverage of the constructs
- The reviewer asks for `...(a && b)` in the row `ObjectLiteralExpression` of spec 016 and for its way out in `docs/unsupported-features.md`, which is made from the samples and `unsupported-page.ts`.
- T-P6-325 (samples `front.ts`, `declarations.ts`) and T-P6-786 change other rows of spec 016; the page is made again by whoever lands second.

### 2026-12-31T21:48Z · obj-O5 · touches: a row on merges built by hand
- `mutation-expr-s06` was red after the review: it expects an internal error for a required key that no source has. A row there holds where the refusal of this task ends.
