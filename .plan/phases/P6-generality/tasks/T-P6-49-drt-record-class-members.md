---
id: T-P6-49
title: "The DRT runs programs with admitted record classes: an instance compared by its record, class members not run as Node exports"
phase: P6
lane: drt
status: in-progress
owner: wf88-impl-T-P6-49
claimed_at: "2026-12-16T02:37:08Z"
size: M
priority: critical-path
depends_on: [T-P6-09]
human_gate: null
touches:
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/run.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/drt/test/compare.test.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/drt/test/record-class*.test.ts"
  - "packages/translate/test/oracle*.test.ts"
  - "packages/cli/test/drt-class-member-kinds.test.ts"
  - "packages/front/test/fixtures/class-member-kinds/admitted.ts"
  - "spec/components/009-drt-encoding.md"
  - "spec/behaviors/006-p4-drt.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-014]
evidence: []
ccr: CCR-EL-320
---

# T-P6-49 — The DRT runs programs with admitted record classes: an instance compared by its record, class members not run as Node exports

> **Status:** `todo` · **Size:** M · **Lane:** drt · **Priority:** critical-path
> **Depends on:** [T-P6-09](T-P6-09-class-member-kinds.md)
> **Filed by:** T-P6-09 (wf77-impl-T-P6-09), from the reviewer's finding F3 (wf77-rev-T-P6-09, 2026-12-15).

## Goal

`ts-lean drt` passes on a program whose classes the front end admits as records (T-P6-05, T-P6-09): a function that returns a fresh instance of an admitted record class is compared by the record the model builds, and the class member functions (`C.constructor`, `C.<method>`, `C.<getter>`, `C.<static>`) are not run as if Node could call them as module exports.

## Why

Two failures, both reproduced by wf77-rev-T-P6-09 on the T-P6-09 branch (577863fac):

1. **Spurious `shape` divergence on a returned instance (made reachable by T-P6-09).** Before T-P6-09 no instance of a program class could be built; now `new C(…)` lowers to `C.constructor`. Repro: `export class Init { readonly a = k * 2; readonly b: string; readonly c = "x"; constructor(b: string) { …; this.b = b + "!" } }` and `export function initRecord(b: string): Init { return new Init(b) }`; `runDrt` with seed 7, 50 cases → 28 divergences, kind `shape`, `$: an instance of Init (the model has plain values only)` (`packages/drt/src/run.ts` `case "instance"`). Node's own fields (`{a:6,b:"!",c:"x"}`) equal Lean's record; only the prototype differs. A spurious divergence is a false DRT verdict (critical-path).
2. **Class members are DRT functions Node cannot call (pre-existing since T-P6-05 for methods; T-P6-09 adds `C.constructor`, getters and statics).** The translator's oracle table (`packages/translate/src/oracle.ts`) lists every member function with `exported: true` (the class is exported), so `runDrt` calls `<module>.C.plus`/`C.of`/`C.constructor`/`C.all` as module exports: `harness` 50/50 for each (`S.plus`, `Calc.of`, `Calc.constructor`, `Init.all`). `ts-lean drt` therefore fails on any program with an admitted class. `packages/cli/test/drt-class-member-kinds.test.ts` (T-P6-09) hides this by filtering the corpus to named module functions.

## Read first

- `packages/drt/src/compare.ts` (the `instance` shape check, the error-class rule `modelledError` of T-P6-06) and `packages/drt/src/run.ts` (`notRun`, the "only exported declarations run" rule)
- `packages/translate/src/oracle.ts` (`OracleEntry.exported`, `exportName`)
- `packages/front/src/types.ts` `recordClassShape` (what makes a class a record: readonly own fields, no private `#` fields, no set accessors) and the T-P6-09 handoff log
- ADR-EL-014 (what the DRT compares)

## Deliverables

- a decision, recorded in this task's handoff (or a D-NN if it changes the DRT's comparison contract): when an instance of a program class the front end admitted as a record is compared with the model's record (own enumerable data properties equal the record's fields, the prototype is the class's, no other own property), and how class member functions are run or skipped (listed under `notRun` with a reason that names the member, or called through `C.prototype`/`C` in Node with the record as receiver)
- the fix, with tests: the `initRecord` repro and a getter/static/method program pass `runDrt` with 0 divergences and 0 harness failures; an instance of a class that is NOT an admitted record (an extra own property, a mutable field) still diverges
- `packages/cli/test/drt-class-member-kinds.test.ts` runs the whole corpus of the fixture (no filter by name), with a function that returns a fresh instance

## Acceptance criteria

- [ ] the repro passes: `runDrt` on `initRecord` (seed 7, 50 cases) → 0 divergences, `totals.harness` 0
- [ ] no class member is a harness failure: `runDrt` on the T-P6-09 fixture `packages/front/test/fixtures/class-member-kinds/admitted.ts`, all functions → `totals.harness` 0, verdict pass
- [ ] a non-record instance still diverges (test)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Do not compare every class instance by its own fields: only a class the front end admitted as a record has the record as its model; an instance of any other class is a real shape divergence.
- A getter is on the prototype, not an own property: the record never holds it.

## Out of scope

- Admitting more class kinds (T-P6-06, T-P6-47, T-P6-48)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (re-filed, D-19)
- Re-filed by [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (owner-delegated panel, 2026-12-15: file-granular touches and shared hubs): `touches` set to the file-granular list of PROTOCOL §5.1. Reason (judge): Read first names `compare.ts`, `run.ts` and `oracle.ts`. `packages/drt/test/**` is replaced by the files it edits plus a task-prefixed new test. It becomes eligible as soon as T-P0-76 is narrowed.
