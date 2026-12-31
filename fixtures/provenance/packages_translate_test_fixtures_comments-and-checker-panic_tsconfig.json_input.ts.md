# `packages/translate/test/fixtures/comments-and-checker-panic/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/comments-and-checker-panic/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-326 (KPI TSL-C3) | hand-written (not upstream code): `s.match(r) ?? []` counted, tested, read, iterated, destructured and held; each function run in Node by the test and `#guard`ed on the emitted Lean; the uses that need an array of strings, with an empty list and without (refused until T-P6-356) | delivered (T-P6-326) |
