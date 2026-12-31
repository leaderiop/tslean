# `apps/json-parse.ts`

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `apps/json-parse.ts` | app | TSL-C1; T-P5-09 (ADR-EL-016, the JSON adapter; not a qadi port) | the `JSON.parse` boundary's corpus example: seven exports that read a settings or payload text through `JSON.parse`, either inspecting the `unknown` result with verified guards (`typeof`, `Array.isArray`, `=== null`, `Object.keys`) or through the ASSUMED cast `JSON.parse(s) as T` to a record, an array of strings and a `{ score: number \| null }`; each catches the `SyntaxError`. A constant of JSON texts seeds the DRT literal pool. No clock, no IDs. The DRT gate runs them in Node against the Lean corpus (`TsLean.Json.parse`, `parseAs`) | planned |
