---
id: T-P6-130
title: "The row of a class stays `extracted` when the type mapper refused its record"
phase: P6
lane: front
status: done
owner: wf145-impl-T-P6-130
claimed_at: 2026-12-24T18:56Z
size: S
priority: normal
depends_on: [T-P6-106]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/refused-class-record-row.test.ts"
  - "packages/front/test/merged-class-records.test.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-130 — the row of a class whose record was refused

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf141-impl-T-P6-106`, which met it while bounding its rule to merged classes.

## Goal
The outcome row of a class whose record the type mapper refused is `refused`, with a code that a located diagnostic of the class carries. Its members keep their own outcomes and codes.

## Why
Measured on `main` `93c18deab`; the class is not merged with anything:

```ts
export class C { readonly v: unknown
  constructor(v: unknown) { this.v = v }
  static s(x: number): number { return x } }
```

`t:src/a.ts#C` is `extracted`, while the program holds the diagnostic `TSL-E101 class C is refused, field v` and no declaration of the record. `C.constructor` is refused `TSL-E101` with its own cause. `lowerClass` asks the type of each field, which maps, and the type mapper refuses the same type as a field of a class record.

No wrong program is accepted: only the report and the count of extracted declarations are wrong. A class without a name (`export default class { … }`) has a row `extracted` and no record either.

## Read first
- `lowerClass`, `refusedMergedRecord` and `olderCauseOrNonFinite` in `packages/front/src/lower/module.ts`; `Slot` in `packages/front/test/unknown-passthrough-params.test.ts`; `RefusedClass` in `packages/front/test/numeric-literal-range.test.ts`

## Instructions
1. Refuse the class row when its record was refused. Do not refuse the members with it: T-P6-106 tried that for every class, and `Slot.constructor` lost its own `TSL-E101` and a class that spells `1e999` its `TSL-E218`.
2. Decide the class without a name, and record the decision.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/refused-class-record-row.test.ts` → exit 0, red before the fix
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/front` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1): deferred to the sentinel (§9.2)

## Out of scope
- A class merged with an interface (T-P6-106, T-P6-120).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T19:28Z · wf145-impl-T-P6-130 · in-progress → review
- Did:
  - `packages/front/src/lower/module.ts`: `refusedOwnRecord` finds the type collection's diagnostic located at a class that is not merged, and the class row is `refused` with its code. The members are lowered as before and keep their outcomes and codes. `isMergedClass` is split out of `refusedMergedRecord`, with no change of behaviour.
  - Same file, `refuseUnmodelledModuleState`: refused type rows are not passed to the module-state pass. Without this, the refused row made the whole class body "code the model does not run": a static method that pushes to a local `let` array got itself, its siblings, the constant it reads and that constant's readers refused `TSL-E244`/`TSL-E217`. A class refused whole has no other row, and the pass still counts it as such code.
  - New test `packages/front/test/refused-class-record-row.test.ts` (22). `merged-class-records.test.ts`: the row of the class without a name is now `refused TSL-E121`, and the row "not merged, its record refused" also checks the class.
- **Decided (Instructions 2): a class without a name is refused `TSL-E121`, located at the class.** A record is keyed by the class's name, so the program has none for it, and its instance members were already refused `TSL-E217` for that. Its static methods stay `extracted`. An error class without a name stays `extracted`: it has no record by design.
- Kept: a class that spells a literal past the double range stays `TSL-E218`. The collection's `TSL-E107` at such a class is not an older cause.
- Acceptance:
  - `npx vitest run packages/front/test/refused-class-record-row.test.ts` → exit 0, 22 passed. Red before the fix: 11 of the first 19 rows failed with `module.ts` of `main`; the 3 rows added later pin the guards.
  - mutants: below
  - `npx vitest run packages/front`: not run, left unticked for the reviewer (§9.2 step 3)
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Affected tests: one `npx vitest run` of 34 files of `packages/front/test` → exit 0, 1110 passed: the two above, `lower-panic*`, `merged-*`, `class-*`, `record-class-*`, `imported-class-types`, `own-nested-class-types`, `unknown-passthrough-params`, `numeric-literal-range`, `adapter-effect`, and the files that assert module-state refusals.
- Cheap gates, exit 0 each: `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `node scripts/check-plan.mjs`; `node scripts/check-plan.mjs --touches-diff T-P6-130`; `gen-tsir-goldens.mjs --check`; `gen-corpus-lean.mjs --check`; `gen-loop-examples.mjs --check`; `npx vitest run tests/vitest-projects.test.ts`; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` for each of 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 88-census-generality-fresh
- Tree: 5ef3f2fd7d50900b56d810e32a535734fc0a6ea5 (commit e37bf45c2, before this entry); base 28a5de1e3. `git merge-tree` with `main` da183844c: no conflict.
- Baseline-only: no full check run
- Probes: 13 hand-applied mutants of the final code, 13 killed, on `refused-class-record-row`, `merged-class-records` and `merged-class-constructor`:
  - merged guard dropped → both "merged with an interface that maps" rows
  - literal guard dropped → "the same, where no query meets the literal and the class has no other row" (survived first; the row was added for it)
  - nameless rule dropped → the 3 rows of a class without a name
  - any diagnostic of the file → "each class carries the diagnostic located at it"
  - no diagnostic found → 10 rows; row always `extracted` → 13 rows
  - `isMergedClass` always false → 17 rows; any interface of the file → "not merged, its record refused …"; any declaration of the name → 11 rows
  - refused type rows passed to the module-state pass → "the refused row does not make the bodies of its members code …"
  - every refused row dropped there → "a refused member's body is still code the model does not run"
  - every type row dropped there → "a service class, whose row is `typeOnly`, is judged as before" (survived first; the row was added for it)
  - the value rows dropped instead → "the refused row does not make the bodies …"
  - 43 throwaway projects compared with `main`: only class rows, the new `TSL-E121` and the reason inside `TSL-E217` messages ("it is refused (TSL-E101)" instead of "it is not extracted") differ.
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: `merged-class-records.test.ts` was added to `touches` in the claim commit 28a5de1e3.
- Open: **T-P6-148** filed: the record of `export default class C` has the id `#default`, so its members are refused and its row is `extracted` when the record maps. This rule refuses its row when the record is refused.
- Next: reviewer: rebase, `packages/front` suite.

### 2026-12-24T19:50Z · wf145-rev-T-P6-130 · review → done
- Verdict: **approved** (§9.2, merge first). Tracker diff of the branch empty; `--touches-diff T-P6-130` exit 0. The deviation (`merged-class-records.test.ts` in `touches`) is accepted: its row for a class without a name states the decided behaviour.
- **`refuseUnmodelledModuleState` change, judged and accepted.** Without it (mutant 6) extracted members and the state they read are refused. A dropped refused type row leaves an interface or alias out of the pass's reading as before, and an enum or a class refused whole without a row, which the pass reads as unmodelled code, as before.
- Acceptance, reviewer's runs:
  - `npx vitest run packages/front/test/refused-class-record-row.test.ts packages/front/test/merged-class-records.test.ts packages/front/test/merged-class-constructor.test.ts` → exit 0, 56 passed. With `module.ts` of `main`: 13 rows of the first two files fail.
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 216 files, 9873 passed, on the tree rebased onto 5dfbb6708 (record 10bd166eab2b04a0).
  - `pnpm check`: deferred to the sentinel (§9.2).
- Probes: 36 throwaway projects compared with `module.ts` of `main`. Beside the class rows, the new `TSL-E121` and the reason in `TSL-E217` messages, one more difference, which the implementer's log does not name: **a class with a refused record and no member row** is now code the model does not run, so state its field initialiser writes is refused `TSL-E244` (`main` extracted it). That is the safe answer, no row carries that initialiser.
- Added by the reviewer: the row "a class with a refused record and no member is such code: no row carries its field initialiser"; it kills mutant 8, which every other row lets pass.
- Reviewer mutants, 11 on the three test files, 10 killed: 1 any diagnostic of the file; 2 a fixed code on the row; 3 literal guard dropped; 4 merged guard dropped; 5 every refused row dropped from the pass; 6 no row dropped; 7 the members' rows lost; 8 a refused type row other than `TSL-E121` read as extracted; 9 `TSL-E107` for a class without a name; 11 the members refused with the record. Survivor 10, the span compared by its start only: equivalent, the collection's diagnostics are those of the module's own file (probed with a refused imported class at the same offset), and a class shares its start with no other declaration.
- Pre-merge gate, exit 0 each: `pnpm typecheck:packages`; `check-front-hygiene.mjs`; `check-plan.mjs`; `gen-tsir-goldens.mjs --check`; `gen-corpus-lean.mjs --check`; `gen-loop-examples.mjs --check`; the 8 cross-package files of the wave prompt; `run-check.mjs --step` for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 88-census-generality-fresh.
- `main` moved during the suite: T-TRK-54 (`packages/translate` and one test) and plan commits, nothing in `packages/front`. Re-run on the final tree, exit 0 each: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check`, `tests/translate-form-guard.test.ts`, and the task's two test files.
- Regenerated artifacts (R4): none listed, none changed.
- Baseline-only: no full check run (§9.2). Flakes: none.
- Filed: **T-P6-150**: a class whose record maps but that has no constructor function carries its field initialisers in no row, and the state they write stays `extracted` (on `main` too). T-P6-148 was missing from the `depends_on` of T-P6-EXIT; added in the same plan commit (5dfbb6708).
