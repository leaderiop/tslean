# `packages/translate/test/fixtures/tag-of-a-claimed-variant/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/tag-of-a-claimed-variant/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-145 (KPI TSL-C3) | hand-written (not upstream code): the tag of a tagged-union value read or compared after a type predicate narrowed it to a variant it may not be (a local, a field, a tuple member, an element, each nil form, an intersection), after a cast or a call, and at a value declared at the variant, each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-145) |
