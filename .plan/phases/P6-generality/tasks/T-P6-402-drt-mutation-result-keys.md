---
id: T-P6-402
title: "The DRT mutation report has one key for all its results, and the key misses most of what a result depends on"
phase: P6
lane: drt
status: claimed
owner: obj-O9
claimed_at: 2026-12-27T12:15Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/drt-mutation.mjs"
  - "scripts/drt-mutation.d.mts"
  - "scripts/lib/drt-mutant-run.mjs"
  - "scripts/lib/drt-mutation-key.mjs"
  - "scripts/check-steps/86-drt-mutation-fresh.mjs"
  - "tests/drt-mutation-key.test.ts"
  - "tests/drt-mutation-fresh.test.ts"
  - ".tasks/decisions/D-35-drt-mutation-result-keys.md"
  - ".tasks/decisions/D-22-drt-mutation-report-class.md"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
  - "vitest.config.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-439
---

# T-P6-402 — one freshness key for each result of the DRT mutation report

> **Filed 2026-12-27 under PROTOCOL §16** by obj-O9, from its line under O9 (found in T-P6-322).

## Goal
Each result of `.reports/tsl/drt/mutation.json` carries a key over all that the result depends on. `--check-fresh` compares every key, and a run repeats exactly the mutants whose key changed.

## Why
The report has one digest, over the generated corpus modules and the synthetic program. A change of `lean/TsLean/**`, `lean/TsLeanCorpus/Shapes.lean`, a corpus `Oracle.lean`, `packages/drt/src/**` or `packages/tsir/src/value.ts` leaves it green, although it can change a result. A change of one corpus module, on the other hand, repeats all 600 mutants (hours).

## Read first
- `scripts/drt-mutation.mjs`, `scripts/check-steps/86-drt-mutation-fresh.mjs`, `tests/drt-mutation-fresh.test.ts`
- D-22, rules M1 to M5

## Instructions
1. The key of a mutant covers: the edit, each corpus module that reaches it with its oracle, `Shapes.lean`, the modules of `lean/TsLean` it imports, the Lean version, the harness and the value codec, the TypeScript source, the seed and the settings.
2. A run keeps a result whose key is current and repeats the others.
3. A decision text changes D-22 M5: what the report claims from now on, and what a change of the harness costs.
4. The report without keys stays valid under the old rule until the next complete run.

## Acceptance criteria
- [ ] `npx vitest run tests/drt-mutation-key.test.ts` → exit 0: for each kind of input one planted change that makes exactly the right mutants stale and one that makes none stale
- [ ] A partial run gives the bytes of a full one on a small selection, in real Lean
- [ ] `node scripts/drt-mutation.mjs --check-fresh` → exit 0 on the committed report without keys
- [ ] `npx vitest run tests/drt-mutation-fresh.test.ts tests/drt-mutation-post-state.test.ts` → exit 0
- [ ] `pnpm check` exits 0: deferred to the sentinel (PROTOCOL §9.2)

## Out of scope
- The complete run itself: it is made once, for T-P6-262 and T-P6-322.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
