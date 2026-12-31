# `packages/translate/test/fixtures/map-size-write-back/**` (`tsconfig.json`, `tsconfig.refusals.json`, `input.ts`, `refusals.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/map-size-write-back/**` (`tsconfig.json`, `tsconfig.refusals.json`, `input.ts`, `refusals.ts`) | test fixture | T-P6-201 (KPI TSL-C3) | hand-written (not upstream code): get-then-push updates of a local map whose size is read after them, by the push and between the `get` and the push, each run in Node by the test and `#guard`ed on the emitted Lean; and the uses of the map that stay refused beside a read of its size | delivered (T-P6-201) |
