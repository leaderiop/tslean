# `packages/front/test/fixtures/overloaded-functions/**` (`tsconfig.json`, `input.ts`, `calls.ts`, `refused/`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/overloaded-functions/**` (`tsconfig.json`, `input.ts`, `calls.ts`, `refused/`) | test fixture | T-P6-85 (ADR-EL-001; KPI TSL-C3) | hand-written (not upstream code; `sameDay` and `diffDays` have the overload signatures of tempo@e80e7f2 `src/sameDay.ts` and `src/diffDays.ts`, and `daysAndOne` the `@ts-ignore`d call of its `src/diffHours.ts`): overload sets lowered from their implementation and callers that resolve to each overload from another module, run in Node beside the emitted Lean; `refused/`: the sets with a claim the implementation does not state (`TSL-E230`) | delivered (T-P6-85) |
