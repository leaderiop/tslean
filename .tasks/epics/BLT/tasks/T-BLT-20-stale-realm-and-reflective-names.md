---
id: T-BLT-20
title: "Reword the stale REFLECTIVE_READERS comment in the reflective-reads fixture and the local REALM_REFUSED_IDS name in builtins-lib.test.ts"
phase: BLT
lane: front
status: done
owner: impl-T-BLT-20
claimed_at: 2026-10-05T13:40Z
size: S
priority: normal
depends_on: [T-BLT-17, T-P0-67]
human_gate: null
touches:
  - "packages/front/test/fixtures/reflective-reads/input.ts"
  - "packages/front/test/builtins-lib.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.18]
fulfils: []
relates: [T-BLT-05, T-BLT-17, T-BUG-05]
---

# T-BLT-20 — Reword stale reflective and realm names

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-BLT-05 handoff (leftover wording) and a later review.

## Goal
No test or fixture names the deleted `REFLECTIVE_READERS` or `REALM_REFUSED` tables as live.

## Why
T-BLT-05 deleted the text-keyed tables; the catalogue (`facts.reflects`, `facts.realm`) is the single source. Two mentions remain: `packages/front/test/fixtures/reflective-reads/input.ts:22` says "The `REFLECTIVE_READERS` row stays, for when that gate lifts", and `packages/front/test/builtins-lib.test.ts:314-324` keeps a local constant `REALM_REFUSED_IDS`.

## Findings addressed
- C03.18: stale names in a frozen fixture comment and a test constant.

## Decision
- D-03 (the catalogue is the single source of reflective and realm facts).

## Deliverables
- `reflective-reads/input.ts`: reword the comment to name the catalogue row (`facts.reflects` of `es/Object#getOwnPropertyDescriptor`), keeping the same line count so spans asserted at fixed lines (`lowering-catalogue-mutants.test.ts:191`) do not move.
- `builtins-lib.test.ts`: rename the local `REALM_REFUSED_IDS` (for example `EXPECTED_REALM_REFUSED`) and reword the comment above it; behaviour unchanged.

## Acceptance criteria
- [x] `rg -n "REFLECTIVE_READERS|REALM_REFUSED" packages/front/test` -> no match
- [x] `pnpm vitest run packages/front/test/builtins-lib.test.ts packages/front/test/lowering-catalogue-mutants.test.ts` passes
- [x] Cheap gate (typecheck:packages, check-front-hygiene, check-plan, generators `--check`); no golden, corpus or digest change

## Out of scope
- Stale comments in `packages/tsir/src/builtins/catalogue.ts` (T-BLT-17).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T15:50Z · impl-T-BLT-20 · claimed → review
- Did: `reflective-reads/input.ts` comment (line 22) now names the catalogue row `facts.reflects` of `es/Object#getOwnPropertyDescriptor`, same line count; `builtins-lib.test.ts` local `REALM_REFUSED_IDS` renamed `EXPECTED_REFUSED_REALM_OPS` (not `EXPECTED_REALM_REFUSED`, which would still match the acceptance regex `REALM_REFUSED`), comment above reworded to `facts.realm`, `it` title no longer says "realm table". Behaviour unchanged.
- Acceptance: `rg -n "REFLECTIVE_READERS|REALM_REFUSED" packages/front/test` exit 1 (no match); `pnpm vitest run packages/front/test/builtins-lib.test.ts packages/front/test/lowering-catalogue-mutants.test.ts` exit 0 (2 files, 49 tests); `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0; all five `scripts/gen-*.mjs --check` exit 0; `reflective-reads.test.ts` exit 0.
- Tree: see commit; base 4c5370b5.
- Baseline-only: no
- Probes: 2 mutations. Dropping `Proxy#revocable` from the expected list: killed by builtins-lib.test.ts. Adding a line after the fixture comment (shifts later spans): survived `lowering-catalogue-mutants.test.ts` (it asserts lines 11 and 15, before the comment) but killed by `reflective-reads.test.ts` (asserts later lines).
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: commit on tsl/T-BLT-20-stale-realm-and-reflective-names
- Deviations: 1. Renamed constant to `EXPECTED_REFUSED_REALM_OPS`, since the task's example name still matches the acceptance regex; accepted.
- Open: none
- Next: none

### 2026-10-05T16:00Z · reviewer-T-BLT-20 · review → done
- Verdict: approved. Diff is only the fixture line-22 reword (line count unchanged), the `EXPECTED_REFUSED_REALM_OPS` rename (identical 12 values; `it` title reworded), comment reword, and the task file. Deviation on the name accepted (acceptance regex matches `REALM_REFUSED`).
- Acceptance re-run unpiped: `rg` exit 1; vitest builtins-lib + lowering-catalogue-mutants + reflective-reads exit 0 (52 tests); typecheck:packages, check-front-hygiene, check-plan, five gen-*.mjs --check all exit 0.
- Mutations: drop `Proxy#revocable` killed; add `Object#assign` killed; insert a fixture line after line 22 survives lowering-catalogue-mutants (asserts lines 11, 15) but killed by reflective-reads. No survivors in scope.
- Gaps (historical, not live, no filing needed): REFLECTIVE_READERS/OWN_KEY_READERS/REALM_REFUSED remain only in change-history rows (spec/README.md, 007, 008), FINDINGS.md, decision D-03, task files, and `.tasks/reports/BUG-exit.md:175` (describes T-BUG-05 as it was).
- Full gate not run (no gate-triggering paths; disk). Rebased onto 12656ae5 trivially.
