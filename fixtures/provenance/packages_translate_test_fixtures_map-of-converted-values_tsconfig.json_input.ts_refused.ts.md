# `packages/translate/test/fixtures/map-of-converted-values/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/map-of-converted-values/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-396 (KPI TSL-C3) | hand-written (not upstream code): what `new Map` is given lands at the entries of the map it builds, and is converted there, and what stays refused; each admitted function run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-396) |
