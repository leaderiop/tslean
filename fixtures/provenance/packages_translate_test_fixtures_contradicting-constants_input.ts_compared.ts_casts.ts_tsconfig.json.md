# `packages/translate/test/fixtures/contradicting-constants/**` (`input.ts`, `compared.ts`, `casts.ts`, `tsconfig.json`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/contradicting-constants/**` (`input.ts`, `compared.ts`, `casts.ts`, `tsconfig.json`) | test fixture | T-P6-572, T-P6-576 (KPI TSL-S2, TSL-C3; CCR-EL-572, CCR-EL-576) | hand-written, no vendored code: unions taken to a union with a member of the same tag and another constant, by casts, predicates and containers (`input.ts`), and the functions of five other fixtures that were accepted since T-P6-398 without a comparison, copied with their calls (`compared.ts`). Read by `contradicting-constants.test.ts`, whose generated unions are made from a seed; no clock, no IDs | delivered (T-P6-572) |
