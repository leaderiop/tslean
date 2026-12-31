# `apps/json-keys.ts`

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `apps/json-keys.ts` | app | TSL-C1; T-P5-06 (ADR-EL-016, the JSON adapter; not a qadi port) | the JSON adapter's corpus example: nine exports calling `JSON.stringify` on numbers, strings, booleans, `null`, arrays (including `T \| undefined` elements) and a tuple: grouping keys, quoted labels, payload fragments. No clock, no IDs. The DRT gate runs them in Node against the Lean corpus (`TsLean.Json`): string escaping including lone surrogates and control characters, NaN and the infinities as `null` | planned |
