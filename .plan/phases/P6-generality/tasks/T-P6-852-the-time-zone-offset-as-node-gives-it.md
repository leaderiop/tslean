---
id: T-P6-852
title: "`getTimezoneOffset` is the exact fraction in Lean and whole minutes in Node, so a theorem about it is PROVEN and false in Node"
phase: P6
lane: lean
status: claimed
owner: obj-O6
claimed_at: 2027-01-01
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/rest-migration.test.ts"
  - "packages/cli/src/lean/repository-built.ts"
  - "lean/TsLean/Lib/DateZone.lean"
  - "lean/TsLean/Tests/DateZone.lean"
  - "lean/TsLean/Tests/GridDateZones.lean"
  - "packages/drt/src/zones.ts"
  - "packages/drt/test/zone-window.test.ts"
  - "packages/drt/test/date-zones.test.ts"
  - "packages/cli/test/drt-zones.test.ts"
  - "packages/translate/test/date-local-time.test.ts"
  - "packages/translate/test/fixtures/date-local-time/zones.json"
  - "scripts/grids/date-zones.mjs"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/006-jsnum-semantics.md"
  - "spec/changes/CCR-EL-855.md"
  - "packages/drt/test/fixtures/date-zones/input.ts"
  - "packages/translate/test/recorded/**"
  - "proof/TsLeanProofs/Generality/B/TempoProofs.lean"
  - ".plan/reports/P6-generality-b.md"
  - .tasks/decisions/D-17-date-realm-assumptions.md
  - features/step-definitions/ExtractSteps.ts
  - packages/cli/test/verify.test.ts
  - packages/front/src/ownership/realm.ts
  - packages/front/test/date-local-time.test.ts
  - packages/front/test/ownership-realm.test.ts
  - spec/behaviors/004-tier1-ownership.md
  - fixtures/golden/tsir/**
  - spec/components/005-tsir-v0.md
  - .reports/tsl/verify/report.json
  - .reports/tsl/census/generality/census.json
  - .reports/tsl/census/generality/against-node.md
  - packages/cli/test/golden/corpus.report.digest.json
  - .reports/tsl/drt/pr.json
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-855
---

# T-P6-852 — The time zone offset as Node gives it

> **Filed 2027-01-01** by obj-O6 on the order of the coordinator: finding G0-3 of the study of gate 0 (`tsl-gate0-study`, `gate0/theorems/t13-offset-with-seconds`). Reviewer: ab8aa09ce4c03d8c2.

## Goal
What is proven about local time is true in Node, also where the offset of a zone has seconds.

## Why
`secondsStay(t) = !Number.isInteger(d.getTimezoneOffset()) || d.getSeconds() === d.getUTCSeconds()` is PROVEN true for every zone and every whole instant. In Node 22 and 26 it is false in Africa/Monrovia at 0 and in Asia/Kathmandu at -5e12. V8 gives the offset in whole minutes, the model kept the exact fraction of ECMA-262. Spec 007 §10 knew the difference as a finding, and the report does not name it.

## Instructions
1. The model gives what V8 gives: `(t - local) / 60000`, cut toward zero.
2. Spec 007 §10 and 006, the rows and the grid say so, and that we follow V8 where it parts from the standard.
3. The same question for every other function of local time: at offsets with seconds, at the jumps of daylight saving, and at the ends of the range. Each is measured against Node in every zone that Node knows.

## Acceptance criteria
- [ ] The theorem of the study is no longer provable, and its negation is proved in a zone with seconds
- [ ] The comparison with Node has no divergence of `getTimezoneOffset` in any zone of the matrix, and the matrix has a zone with seconds after 1970
- [ ] A table of the neighbours, each measured
- [ ] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
