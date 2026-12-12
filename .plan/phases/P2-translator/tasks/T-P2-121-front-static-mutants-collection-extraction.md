---
id: T-P2-121
title: "Front's mutants stop being static: move the extractions front test files make while collected into their tests (T-P2-102 row 1)"
phase: P2
lane: front
status: in-progress
owner: wf57-impl-T-P2-121
claimed_at: 2026-12-12T17:53:51Z
size: L
priority: normal
depends_on: [T-P2-120, T-P2-141, T-P2-144]
human_gate: null
touches:
  - "packages/front/test/callable-object-types.test.ts"
  - "packages/front/test/callee-identity.test.ts"
  - "packages/front/test/collection-constructor-refusals.test.ts"
  - "packages/front/test/collection-constructors.test.ts"
  - "packages/front/test/externals-from-lowered-calls.test.ts"
  - "packages/front/test/field-callee.test.ts"
  - "packages/front/test/identity-wiring.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/null-undef.test.ts"
  - "packages/front/test/numeric-literal-range.test.ts"
  - "packages/front/test/overloaded-function-types.test.ts"
  - "packages/front/test/panic-survivors.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/front/test/record-field-accounting.test.ts"
  - "packages/front/test/recursive-types.test.ts"
  - "packages/front/test/rest-function-types.test.ts"
  - "packages/front/test/rest-params.test.ts"
  - "packages/front/test/scope.test.ts"
  - "packages/front/test/spread-merge.test.ts"
  - "packages/front/test/string-literal-receiver.test.ts"
  - "packages/front/test/switch-clause-exits.test.ts"
  - "packages/front/test/switch-default-fallthrough.test.ts"
  - "packages/front/test/switch-labels.test.ts"
  - "packages/front/test/switch-negative-label.test.ts"
  - "packages/front/test/this-parameter-declaration.test.ts"
  - "packages/front/test/this-parameter-generic.test.ts"
  - "packages/front/test/this-parameter.test.ts"
  - "packages/front/test/support/extract-cache.ts"
  - "packages/front/test/block-lambda.test.ts"
  - "packages/front/test/capture-read.test.ts"
  - "packages/front/test/generic-recursive-interfaces.test.ts"
  - "packages/front/test/number-literal-unions.test.ts"
  - "packages/front/test/memo-in-tests.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P2-121 — Front's mutants stop being static

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** normal
> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) Decision 13 (cost at the root). Filed by wf49-impl-T-P2-64 (PROTOCOL §6 step 5) from T-P2-64's census (2026-12-12). **Gate:** T-P2-102 (Finding 2) and T-P2-99 (instruction 4) judged this change to be outside Decision 13's list of allowed cost changes and sent it to the owner with H-16. It stays gated on H-16 until the owner, or an owner-delegated panel, admits it: either by resolving H-16 this way, or by a superseding decision reading Decision 13's "only the changes the profile justifies" as covering it (the profile, T-P2-102 row 1, does justify it). The plan commit that records that decision sets `human_gate: null`.

## Goal

At one commit, front's mutation plan has far fewer static mutants than the census's 25,114 of 29,257 (85.8 %), and every mutant's status is identical before and after the change (D-15 Decision 13's gate), so a front area or attestation run costs what its covering tests cost instead of the whole suite per mutant.

## Why (measured)

T-P2-64's census (`node scripts/mutation-enumerate.mjs --package front --json --timing`, `main` c641b568, 2026-12-12, committed config with `isolate: false` since T-P2-103, T-P2-102's 45 dry-run failures passed through `TSL_STRYKER_SKIP_FILE`): 29,257 mutants, **25,114 static** (24,881 hybrid, 233 only-static), 4,143 non-static, 0 NoCoverage. The dry run ran 7,762 tests (net 1,321 s). Each static mutant runs every test, so the summed covering-test time is **9,223 machine-h** (survivor bound), and about **7,190 machine-h** projected for one Phase A run with T-P2-99's k = 0.78: one front attestation would take about 75 wall-days at one runner slot of concurrency 4. Every front area task (T-P2-122..135) projects 288 to 1,205 machine-h. T-P2-102 measured the static share at 86 % under `isolate: true` and left it unmeasured under `isolate: false`; the census shows it is the same.

T-P2-102 (row 1, `raw/collection-extractors.json`) traced the cause: 27 front test files extract (call tsgo for 108 to 7,956 ms) while vitest collects them, outside any test, 26 of them in an `async describe` body and `lower-panic.test.ts` in a top-level loop. Stryker's per-test coverage counts code run outside a test as static.

## Read first

- `.reports/tsl/mutation-cost/README.md` (row 1, Findings 2) and `raw/collection-extractors.json`; T-P2-99's `.reports/tsl/mutation-pilot/README.md` (k, the projection).
- D-15 Decision 13: "never sample, drop or weaken tests", "each gated on identical mutant statuses at the same commit".
- `packages/front/test/support/extract-cache.ts` (`extractCached`).

## Instructions

0. Confirm the gate is resolved (`human_gate: null` on `main`) before claiming.
1. Move each collection-time extraction of the 27 files in `touches` (T-P2-102's list) into the tests that read it (or into a per-test helper), keeping every assertion. A single extraction left at collection keeps every mutant it reaches static, so re-run T-P2-102's collection probe (`.reports/tsl/mutation-cost/README.md` "Method" step 5) at the head and treat any other front file it shows as extracting while collected the same way (a §6.3 `touches` amendment).
2. Re-run the enumerator at the head; record the static, hybrid and only-static counts and the summed covering-test time against the census figures above.
3. Gate (Decision 13): over one area of front at one commit, the mutant statuses before and after the change are identical by mutant key (T-P2-103's method). Record the comparison.

## Acceptance criteria

- [ ] the gate is resolved on `main` before the claim (cite the plan commit)
- [ ] the enumerator's static count at the head and the summed covering-test time, against the census (25,114 static; 9,223 machine-h), in the handoff
- [ ] identical mutant statuses before and after over one area at one commit (cite both reports and the comparison)
- [ ] `npx vitest run packages/front` green, with the same test count as before
- [ ] `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` is empty
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A `beforeAll` hook runs outside a test too: moving the extraction into a hook keeps the mutant static.
- A memo shared across tests (`extractCached`, `cached ??=`) attributes the extraction's coverage to the first test that fills it. Under `isolate: false` a module-level memo can also survive from one mutant run to the next and hand a later mutant a result computed under another mutant. Either way, mutant statuses could change: that is what the identical-status gate catches.
- Never drop, sample or weaken a test to save time (D-15 Decision 13).

## Out of scope

- `src` changes (T-P2-102 row 2, `project.ts`'s library fetch, is a separate change); the score itself (T-P2-64 and its areas).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12 · wf49-impl-T-P2-64 · created
- Filed from T-P2-64's census: the front areas and the front attestation are unaffordable while 85.8 % of front's mutants are static. Gated on H-16, which T-P2-99 escalated this change under; no gate was decided here.
