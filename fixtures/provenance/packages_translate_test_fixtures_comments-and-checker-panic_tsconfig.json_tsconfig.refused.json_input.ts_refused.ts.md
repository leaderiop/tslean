# `packages/translate/test/fixtures/comments-and-checker-panic/**` (`tsconfig.json`, `tsconfig.refused.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/comments-and-checker-panic/**` (`tsconfig.json`, `tsconfig.refused.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-326 (KPI TSL-C3) | hand-written (not upstream code): `s.match(r) ?? []` counted, tested, read, iterated, destructured and held; each function run in Node by the test and `#guard`ed on the emitted Lean; the uses that need an array of strings, refused with an empty list and without | delivered (T-P6-326) |
