---
id: T-PS-12
title: "Wire `//@ requires` / `//@ ensures` into extraction so `ts-lean analyze` checks them"
phase: PS
lane: front
status: in-progress
owner: omp-smt
claimed_at: 2026-09-29T22:50:00Z
size: M
priority: critical-path
depends_on: [T-PS-02, T-PS-03]
human_gate: null
touches:
  - "packages/front/src/extract.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/specs.ts"
  - "packages/front/test/**"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/test/**"
  - "fixtures/golden/tsir/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-C6, TSL-E5]
adrs: [ADR-EL-015]
evidence: []
ccr: CCR-EL-157
---

# T-PS-12 — Wire `//@ requires` / `//@ ensures` into extraction so `ts-lean analyze` checks them

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Depends on:** [T-PS-02](T-PS-02-spec-annotations.md), [T-PS-03](T-PS-03-smt-planner.md)
> **Unblocks:** [T-PS-07](T-PS-07-claim-levels.md), [T-PS-EXIT](T-PS-EXIT-ps-exit.md)

## Goal

`extractProgram` populates `TsirFunction.specs` from the `//@` annotations above each function, so `pnpm ts-lean analyze --project <tsconfig>` plans and solves the `spec` query for user code, not only for the hand-built bench TSIR.

## Why

T-PS-02 is `done` and its pieces work in isolation (`collectSpecAnnotations`, `materializeSpecFile`, `lowerSpecExpression`, 4 tests), but nothing calls them in the pipeline: `packages/front/src/lower/module.ts` builds every function with `specs: null`. The T-PS-02 handoff says so ("the TsirFunction.specs population is the second-pass consumer's step (T-PS-03's planner loads the specs alongside the module JSON)"), and T-PS-03 did not pick it up. Measured 2026-09-29:

```ts
//@ ensures __result > 0
export function score(a: number, b: number): number {
  if (a === 6546435456) return -1
  return 1
}
```

`pnpm ts-lean analyze --project <that tsconfig>` → `2 functions — 0 REFUTED, 2 BOUNDED`, and the report lists only `query: "no-fail"`. The `ensures` is never planned. Today the user-facing promise of the analyzer ("write the property, get a counterexample") does not work end to end.

## Read first

- `.plan/phases/PS-smt/tasks/T-PS-02-spec-annotations.md`, the whole handoff log (route (a), the async two-pass structure)
- `packages/front/src/specs.ts`, `packages/front/test/specs.test.ts` (the working second-pass flow to lift into the pipeline)
- `packages/front/src/extract.ts` (`extractProgram`), `packages/front/src/lower/module.ts` (`specs: null`)
- `packages/cli/src/commands/analyze.ts` (`runAnalyze`), `packages/smt/src/plan.ts` (`spec` query only when `specs.ensures.length > 0`)
- spec 005 §2 (TsirSpecs, reserved `__result`), revision 1.1 note

## Deliverables

- `extractProgram`: after the main lowering pass, for every function with at least one `//@` annotation, materialize the synthetic spec file (in a scratch location inside the project's include scope, never inside the user's source tree), run the second `withProject` pass, lower each wrapper with `lowerSpecExpression`, and set `specs: { requires, ensures }` on the function. Functions without annotations keep `specs: null`.
- Clean-up of every synthetic file and any tsconfig change, including on failure (try/finally), with the TSIR still byte-deterministic (TSL-S6).
- Spec refusals (for example a call inside a spec, E214) surface as diagnostics on the function, not as a crash.
- Golden TSIR regenerated if any corpus fixture carries `//@` lines (`node scripts/gen-tsir-goldens.mjs`); otherwise unchanged.
- A CLI test: the `score` file above (with `if … { return -1 } else { return 1 }` until T-PS-10 lands) through `runAnalyze` → a `spec` query entry.

## Acceptance criteria

- [ ] the T-PS-02 fixture `pos` function (`requires n > 0`, `ensures __result > 0`) extracts with non-null `specs` holding one requires and one ensures — `pnpm vitest run packages/front/test/`
- [ ] `pnpm ts-lean analyze --project <fixture with the score function>` reports a `spec` query for `score`; after T-PS-10 and T-PS-11 it is `REFUTED` with input `a = 6546435456`
- [ ] a function whose spec calls another function is extracted with a diagnostic and `specs: null`, and the run does not crash
- [ ] no synthetic `__specs_*.ts` file and no modified tsconfig remain after extraction (success and failure paths) — test asserts the directory listing
- [ ] `node scripts/check-determinism.mjs --tsir` passes
- [ ] `pnpm check` exits 0

## Pitfalls

- The T-PS-02 test rewrites the fixture's `tsconfig.json` to add the synthetic file. Doing that to a user's tsconfig is not acceptable; use a generated tsconfig that `extends` theirs.
- The second pass re-opens the project: keep it to one extra pass per program, not one per function (TSL-P1 is already a waived miss).
- `__result` is a reserved binding; a user parameter named `__result` must be refused, not shadowed.

## Out of scope

- The early-return encoding defect (T-PS-10) and replay decoding (T-PS-11); this task only makes the annotations reach the planner.
- Claim levels in the report (T-PS-07).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · Claude (owner session) · created
- Found while recording a real analyzer run for `docs/tslean-intro.html`. The page currently shows a run where the ensures was attached by hand (`fn.specs = { requires, ensures }` on the extracted TSIR, then `solveQueries` + `replayCounterexample`), and says so on the page. Once this task lands, that run can be reproduced with the plain CLI.
