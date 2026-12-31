# `packages/translate/test/fixtures/narrowing-find/**` (`tsconfig.json`, `input.ts`, `constants.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/narrowing-find/**` (`tsconfig.json`, `input.ts`, `constants.ts`, `refused.ts`) | test fixture | T-P6-161 (KPI TSL-C3) | hand-written (not upstream code): `find` by a type predicate that is true or false of the element it finds, the value read for its tag, tested, passed and returned, on a plain and an optional-chain receiver and over elements that may be absent, and a `find` that narrows nothing, each run in Node by the test and `#guard`ed on the emitted Lean; `constants.ts` holds kept elements in the run of a module constant, and `refused.ts` the claims and elements with no emission | delivered (T-P6-161) |
