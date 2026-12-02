---
id: T-P2-76
title: "Translate Stryker raise, area emit: print.ts, program.ts, facade.ts, translation.ts, types.ts, oracle.ts, externals.ts, shapes.ts, unions.ts, refusal.ts, library-args.ts ≥ 80 (ignoreStatic)"
phase: P2
lane: translate
status: in-progress
owner: wf35-impl-T-P2-76
claimed_at: 2026-12-02T12:48:53Z
size: M
priority: normal
depends_on: [T-P2-70]
human_gate: null
touches:
  - "packages/translate/test/mutation-emit*.test.ts"
  - "packages/translate/test/fixtures/mutation-emit*/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-76 — translate area `emit` reaches a mutation score ≥ 80

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> Part of the split of T-P2-65's package goal; T-P2-69 closes the package. Read T-P2-68's handoff (the per-file table, the probe switch) and T-P2-65's (`mutation-type-decls.test.ts`, the model for these tests).

## Goal

`TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/print.ts,packages/translate/src/program.ts,packages/translate/src/facade.ts,packages/translate/src/translation.ts,packages/translate/src/types.ts,packages/translate/src/oracle.ts,packages/translate/src/externals.ts,packages/translate/src/shapes.ts,packages/translate/src/unions.ts,packages/translate/src/refusal.ts,packages/translate/src/library-args.ts npx stryker run stryker.config.mjs` exits 0 (score ≥ 80, static mutants ignored per T-P2-70).

## Instructions

1. Measure the area with the narrowed run above (`TSL_STRYKER_INCREMENTAL=1`, under the §14 load guard). List survivors and no-coverage per file.
2. Kill them in new in-process files `packages/translate/test/mutation-emit*.test.ts` (fixtures under `packages/translate/test/fixtures/mutation-emit*/`). Assert behaviour the spec or a model states, not the mutant's text. Do not spawn processes in them.
3. Timeouts count as detected: check each Timeout is a real non-termination (`Hit limit reached`), not a slow test; list the rest as survivors.
4. Equivalent mutants: record each with the reason; above 2 % of the area, stop and report (§10).

## Acceptance criteria

- [ ] the narrowed run exits 0; cite score, Ignored count, and the report path
- [ ] `npx vitest run packages/translate` green
- [ ] `git diff main...HEAD -- 'stryker.config.*'` is empty
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- Other areas; the config (T-P2-70); the package close (T-P2-69).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · orchestrator · created
- Filed from T-P2-68's re-measure and the owner's standing instruction to take the orchestrator's recommendation (2026-12-01): translate's score is measured with Stryker's `ignoreStatic` (T-P2-70), and the raise is split per area.
