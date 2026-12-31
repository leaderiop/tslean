# `apps/unknown-questions.ts`

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `apps/unknown-questions.ts` | app | T-P6-434 (KPI TSL-S2; not a qadi port) | every question the subset admits of an `unknown` value, one export for each, so that the DRT gate compares each definition of `TsLean.Unknown` with Node on its own; seven exports put a value in that a random draw seldom holds (`undefined` under an own key, NaN, `null` beside `undefined`, the names of `Object.prototype`). `scripts/drt-mutation.mjs` has a defect of each definition. No clock, no IDs, no randomness; hand-written | planned |
