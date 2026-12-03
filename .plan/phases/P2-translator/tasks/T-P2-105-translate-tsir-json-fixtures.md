---
id: T-P2-105
title: "TSIR-JSON test fixtures for translate (CONDITIONAL on T-P2-102 and a D-05 Decision 6 amendment), migrated in groups with identical mutant statuses"
phase: P2
lane: translate
status: claimed
owner: wf41-impl-T-P2-105
claimed_at: 2026-12-03T17:18:36Z
size: L
priority: normal
depends_on: [T-P2-102]
human_gate: null
touches:
  - "packages/translate/test/fixtures/tsir-json/**"
  - "packages/translate/test/tsir-fixtures.ts"
  - "scripts/gen-translate-tsir-fixtures.mjs"
  - "scripts/check-steps/69-translate-tsir-fixtures.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-105 — TSIR-JSON test fixtures for translate (conditional)

> **Status:** `todo` · **Size:** L · **Lane:** translate · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clause 13. **CONDITIONAL:** start only if T-P2-102 shows that front extraction dominates translate's mutation cost **and** a D-05 Decision 6 amendment (`.tasks/decisions/D-05-translator-linking.md`) is approved. If either does not hold, the claimer records the evidence and sets the task `dropped` with the reason. **§7 exception (a):** the diff touches `scripts/**`, so this is a solo merge with the implementer's one full check.

## Goal

Translate tests that today extract TypeScript through front read pre-generated TSIR-JSON fixtures instead, generated from the TS sources, kept fresh by a `--check` step, and migrated in groups, each group leaving mutant statuses identical.

## Why

If front extraction dominates the per-mutant cost of translate (T-P2-102), every translate mutant pays for a TypeScript program it does not mutate. D-05 Decision 6 governs how translate tests obtain their input, so the change needs its amendment first. The panel rejected an unconditional migration, and equivalence checked on a single reference slice.

## Read first

- T-P2-102's table; D-05 (Decision 6); `packages/translate/test/support/translate-one.ts`; PROTOCOL §8 D-11 rules (a new generated fixture set is not in the closed regenerated class unless a superseding decision admits it).

## Deliverables

- `scripts/gen-translate-tsir-fixtures.mjs` (deterministic, offline) and its `--check` form in `scripts/check-steps/69-translate-tsir-fixtures.mjs`.
- `packages/translate/test/fixtures/tsir-json/**` and a loader `packages/translate/test/tsir-fixtures.ts`.
- Per group, the migrated test files: add them to `touches` by a §6.3 amendment at claim time, after checking §3 rule 4 (several translate test files and `packages/translate/test/support/**` belong to in-flight tasks today).

## Acceptance criteria

- [ ] the two start conditions are recorded with evidence (T-P2-102 ranking; the approved D-05 amendment)
- [ ] per group: identical mutant statuses at the same commit on every mutant covered by that group's tests, compared by mutant key (T-P2-94); recorded per group
- [ ] `node scripts/gen-translate-tsir-fixtures.mjs --check` exits 0, and the check step fails on a one-byte fixture edit
- [ ] `npx vitest run packages/translate` green
- [ ] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's)

## Out of scope

- Front's own harness cache (T-P2-106); weakening or dropping any test.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-105" (conditional); record D-15.
