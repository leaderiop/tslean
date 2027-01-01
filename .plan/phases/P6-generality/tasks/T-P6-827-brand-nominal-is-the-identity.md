---
id: T-P6-827
title: "`Brand.nominal` of effect is refused, though it only gives its argument back: 7 constants of qadi's core and 8 functions behind them"
phase: P6
lane: front
status: done
owner: obj-O7
claimed_at: 2027-01-01T13:34Z
size: S
priority: normal
depends_on: [T-P6-825]
human_gate: null
touches:
  - "packages/front/src/adapters/effect-types.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/test/effect-match.test.ts"
  - "packages/front/test/fixtures/effect-match/refused.ts"
  - "packages/front/test/fixtures/panic-match/input.ts"
  - "packages/front/test/lower-panic-fixtures.test.ts"
  - "scripts/effect-releases.mjs"
  - "tests/effect-releases.test.ts"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - ".reports/tsl/census/**"
  - ".github/README.md"
  - ".plan/KPI-GATES.md"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/src/adapters/effect-brand.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/effect-brand.test.ts"
  - "packages/front/test/fixtures/effect-brand/**"
  - "packages/translate/test/effect-brand.test.ts"
  - "packages/translate/test/fixtures/effect-brand/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
  - "scripts/effect-releases-programs.mjs"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
  - ".plan/mutation-scope.json"
  - "vitest.config.ts"
  - "docs/unsupported-features.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/changes/CCR-EL-840.md"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: CCR-EL-840
---

# T-P6-827 — `Brand.nominal<T>()` is the function that gives its argument back

> **Filed 2027-01-01** by obj-O7, on the order of the coordinator. A new feature, no finding.

## Goal
`const make = Brand.nominal<T>()` is read as the function `(x) => x` from the base type of the brand to the brand, and its calls are accepted.

## Read first (2027-01-01)
- `Brand.nominal` has the same code in 4.0.0-rc.117, 4.1.2 and 4.2.3: `Object.assign(input => input, { option, result, is })`. Run on all three: it gives back the same object, keeps -0, and has the own keys `option`, `result`, `is`. Each call of `nominal` makes a new function.
- `types/brand.ts` reads a brand on a text as the text. A brand on anything else is refused `TSL-E108`.

## Scope
- Accepted: the constant, and each call of it with one argument, also handed to a function (`roles.map(makeRoleName)`).
- Refused, each with a row: `.option`, `.result`, `.is`, `Brand.make`, `Brand.check`, `Brand.all`, and a comparison of two such functions.
- A brand on a number, a boolean or a record: only what the reading of the brand type supports, so refused today; one row each.

## Estimate, to be compared in the handoff
15 declarations of 995 in qadi's core, by the scan of 2027-01-01 (T-P15-03): `makeSubjectId`, `makeResourceId`, `makeRoleName`, `makeActionName`, `makeEventName`, `makeRelationName`, `makeLabelName`, and `hasRole`, `hasAction`, `hasActed`, `hasNotActed`, `hasRelationship`, `labeled`, `anyOfRoles`, `allOfRoles`. None in the outside projects.

## Instructions
1. The base is the head of T-P6-825.
2. The handoff gives the new number of qadi and says what was wrong in the estimate.

## Handoff

- **2027-01-01T15:51Z — obj-O7, built; head d7f26d4de on `tsl/T-P6-827`, in the round of landing place 2.**
  - **qadi:** 147 of 995 declarations are extracted, translated and accepted by Lean, before 132; 480 refused, before 495. No declaration that Lean accepted before is lost.
  - **The estimate was right:** 15 declarations, and they are the 15 named above.
  - **Accepted** is only the call of the constant as a function. `.option`, `.result`, `.is`, `Brand.make`, `Brand.check`, `Brand.all`, a comparison of two such functions, and a brand on a number, a boolean or a record are refused, each with a row.
  - **A property put on the constant** (a question of the reviewer): what puts one there and what reads one is refused, rows r21 to r25.
  - **Review:** ab8aa09ce4c03d8c2, yes for d7f26d4de, on the condition that the gate is green. static-steps is green on d7f26d4de (obj-O7). On this base the lower-panic files and outcomes run in the gate of landing place 2 only; obj-O7 stopped its own runs for that.

### 2027-01-01T17:51Z · obj-O7-rev-421 (reviewer) · review → done (bfd2c10b6)
- **Status:** the head still said `claimed`. The author's note above says that it is built and in review, so this entry takes both steps.
- **Read:** the five commits up to d7f26d4de, without a finding left. In bfd2c10b6 they are ea27a7b5d, 2ce72ac2d, cd65fafbb, f27ea948c and 558ccd42a. `git range-diff`: four are the same patch, and the first differs only beside a name that T-P6-830 added to a comment of `tests/mutation-scope.test.ts`.
- **Run by me, on ca2dfa719:** six near test files, 59 green; the panic row of the task, green; about 75 uses of a brand in programs of my own, each read right or refused; 7 functions with 28 answers in real Lean, equal to Node, and 28 of 28 altered answers found. Of 8 hand mutants 7 were red; the eighth, which drops the name `nominal`, changes nothing for a program that TypeScript accepts.
- **Compared, not made again:** the census of qadi. 147 of 995 declarations, 15 more than before, none lost; 480 refused.
- **Gate of landing place 2 on bfd2c10b6** (tree aaea001be), 2027-01-01, 18:34 to about 18:50 local time, as the landing place reports it: green, 34 checks, 9 of them kept from 558ccd42a, where nothing that they read had changed. front 413 files, 24,090 tests; translate 470 files, 5,930 tests; cli 129 files, 3,169 tests and 1 skipped; drt 51 files, 1,115 tests and 1 skipped. Also green: outcomes, static-steps, qadi-e2e, throw-free, generality-census, recorded-tsir.
- **The condition of my yes is met:** the four lower-panic files are in the green front suite.
- **Not run by me:** the whole suites, the other panic rows, types and lint. **Not run by anyone for this landing:** `pnpm check` (the sentinel, §9.2); mutation tests.
