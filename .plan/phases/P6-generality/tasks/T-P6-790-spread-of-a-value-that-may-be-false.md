---
id: T-P6-790
title: "A literal that begins with the spread of a value that may be `false` (`{ ...(c && { s: \"t\" }), n }`) is accepted, and Lean rejects the module"
phase: P6
lane: front
status: review
owner: obj-O5
claimed_at: 2026-12-31T19:31Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/expr/object.ts"
  - "packages/translate/src/expr/spread-update.ts"
  - "packages/translate/test/spread-behind-a-test.test.ts"
  - "packages/translate/test/fixtures/spread-behind-a-test/**"
  - "packages/translate/test/fixtures/conditional-spread-of-literals/refused.ts"
  - "packages/front/test/conditional-spread-of-literals.test.ts"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
  - "vitest.config.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/changes/CCR-EL-793.md"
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
- [x] a row for each position (first, last, between, alone, over an earlier field, under a later one, nested, twice), equal to Node and red on main
- [x] a row for a condition that is `false`, `undefined`, `null`, 0, NaN and "", and for which error is thrown first
- [x] a base that may be no record and is not written as `a && b` is refused by its code
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T19:31Z · obj-O5 · filed and claimed
- Branch `tsl/T-P6-790`, from main.

### 2026-12-31T19:36Z · obj-O5 · modelled, not refused; touches
- By word of the coordinator the form is modelled. The rule is in the front end, which has the source of a conditional already.
- `packages/front/src/lower/expr/object.ts` is shared with T-P6-330, which changes one import and one message in `collectSources`; this task changes `spreadSources`. a868d9042a7000864 knows it; the second one to land rebases.
- `conditional-spread-of-literals` keeps the form as refused (`andThen`); the row moves. Reviewer: a4acaf9379d5cf3d7.

### 2026-12-31T20:14Z · obj-O5 · handoff
- **Rule.** `...(a && b)` has the sources of `...(a ? b : {})` (`spreadSources`), in every position. Where the type of `a` has no falsy value it is the spread of `b`; an `a` that may fail or has an effect is refused there (TSL-E214), since it would be thrown away.
- **Guard.** `emitSpreadUpdate` refuses each other base that is no record (TSL-E500). Lean rejected it before. It is reached by `((c && x) satisfies false | S)`.
- **Rows.** 43 functions, each at 4 arguments, equal to Node in Lean with the error that is thrown first; a control; 3 refused functions. Conditions: `false`, `undefined`, `null`, 0, NaN, "".
- **Moved.** `andThen` of `conditional-spread-of-literals` was refused TSL-E216 and is accepted now. Spec 005 has the rule (CCR-EL-793).
- **Mutants by hand.** 8 of 8 red, each front one on a fresh extraction. Without the front rule the rows are red.
- **No users found.** The form has 0 uses in qadi, the vendored libraries, `fixtures/apps` and `fixtures/corpus`; the censuses do not change.
- **Not run.** `pnpm check`.
- **Shared file.** `object.ts` with T-P6-330 (local lines).
- **Checks green.** Types, test types, front hygiene, spec changes, goldens, corpus, gate readers, recordings, the three censuses, the Lean scenarios, the related tests and guards. Measured on the base before T-P6-323; the merge with main has no conflict.
- **Open when this was written.** The panic files and the construct coverage were still running.
