---
id: T-P2-70
title: "The translate mutation gate ignores static mutants (each one runs the whole suite) and reports how many it left out"
phase: P2
lane: process
status: in-progress
owner: wf33-impl-T-P2-70
claimed_at: "2026-12-02T00:37:43Z"
size: S
priority: normal
depends_on: [T-P2-68]
human_gate: null
touches:
  - "stryker.config.mjs"
  - "stryker.config.gate.mjs"
  - "scripts/check-steps/65-mutation.mjs"
  - "tests/mutation-gate.test.ts"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-275
---

# T-P2-70 — translate's mutation score is measured without static mutants

> **Status:** `in-progress` · **Size:** S · **Lane:** process · **Priority:** normal
> **Decision (2026-12-01, orchestrator recommendation under the owner's standing instruction):** option (a) of the T-P2-68 follow-up. Reverse it by owner decision only.

## Goal

After T-P2-68, translate's mutation run includes 994 tests, and a *static* mutant (code that runs at module load, so per-test coverage cannot narrow it) runs all of them: about 5.5 min each. With 6,827 static mutants, a full run is about 150 machine-hours, so the package score cannot be measured. Stryker's `ignoreStatic` leaves static mutants out of the run and the score, and reports them as Ignored. This task turns it on **for translate only** and makes every translate score cite the number ignored, so the gate stays honest about what it does not measure.

## Instructions

1. `stryker.config.mjs`: `ignoreStatic: true` when `TSL_STRYKER_PACKAGE=translate` (a per-package table in `stryker.config.gate.mjs` beside `BREAK`, not an env switch a run can forget). tsir and front are unchanged.
2. Check-step 65's consistency check: the per-package `ignoreStatic` table is read from one place and its packages exist; add a test in `tests/mutation-gate.test.ts`.
3. DoD row 45 (`spec/process/definitions-of-done.md`) and the planned-gates row: state that translate's score excludes static mutants, and that each reported translate score gives the Ignored count. Add a CCR line to `spec/README.md` (append-only cell).
4. Measure once: a narrowed run (`TSL_STRYKER_MUTATE=packages/translate/src/print.ts`) shows the static mutants as Ignored and finishes in minutes; cite it.

## Acceptance criteria

- [ ] `npx vitest run tests/mutation-gate.test.ts` green; `node scripts/check-steps/65-mutation.mjs` exit 0
- [ ] narrowed translate run: Ignored count > 0, wall time cited
- [ ] a tsir narrowed run is unchanged (no Ignored)
- [ ] `pnpm check` exits 0 (§7 exception (a) applies only if `scripts/**` changes; then the implementer runs it once)

## Out of scope

- Killing mutants (T-P2-71..76, T-P2-69).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · orchestrator · created
- Filed from T-P2-68's re-measure and the owner's standing instruction to take the orchestrator's recommendation (2026-12-01): translate's score is measured with Stryker's `ignoreStatic` (T-P2-70), and the raise is split per area.
