---
id: T-P6-790
title: "A literal that begins with the spread of a value that may be `false` (`{ ...(c && { s: \"t\" }), n }`) is accepted, and Lean rejects the module"
phase: P6
lane: translate
status: claimed
owner: obj-O5
claimed_at: 2026-12-31T19:31Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr/spread-update.ts"
  - "packages/translate/test/spread-of-a-variant.test.ts"
  - "packages/translate/test/fixtures/spread-of-a-variant/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null
---

# T-P6-790 — A literal that begins with the spread of a value that may be `false` (`{ ...(c && { s: "t" }), n }`) is accepted, and Lean rejects the module

> **Filed 2026-12-31T19:31Z under PROTOCOL §16** (O5) by obj-O5, from the comparison of spread programs with Node that the coordinator asked for before the next slice.

## Goal
No accepted spread gives Lean that does not compile.

## Why
```ts
export const f = (k: number): string => { const o = { ...(k > 1 && { s: "t" }), n: k }; return `${o.n}/${o.s ?? "-"}` }
```
Lean: "`Shapes.Sum_boolean_record_…` is not a structure". The front end gives a `spreadUpdate` whose base is `boolean | record`, and `emitSpreadUpdate` writes a structure update of it. It refuses the spread of a tuple and of a tagged union, but not this one. After another property the front end refuses the same spread (TSL-E216). It is no wrong value: the build stops.

## Measured on main b87e53c69
- Two rounds of spread programs against Node: generic records, explicit `undefined` and `null`, order of evaluation with two errors, variants. No accepted function had another value than Node, nor another first error.
- Of 28 further programs with other values in that place (nil, text, list, tuple, map, set, function, error, instance, dictionary, union of records), only a base that may be `false` has the fault.
- The scan of `.plan/reports/P6-open-task-uses` has no row for it; a scan by syntax found no such spread in qadi, the vendored libraries, `fixtures/apps` and `fixtures/corpus`. So it is refused and not modelled.

## Instructions
1. `emitSpreadUpdate` refuses each base that is no record, by one rule.

## Acceptance criteria
- [ ] a row for `c && { … }` and for `c && record` as the first source, alone, before a field and before another spread, refused by its code and red on main
- [ ] `c ? { … } : {}` in the same place stays accepted
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T19:31Z · obj-O5 · filed and claimed
- Branch `tsl/T-P6-790`, from main.
