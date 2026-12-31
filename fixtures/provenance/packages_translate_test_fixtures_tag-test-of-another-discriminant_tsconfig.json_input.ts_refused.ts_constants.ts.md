# `packages/translate/test/fixtures/tag-test-of-another-discriminant/**` (`tsconfig.json`, `input.ts`, `refused.ts`, `constants.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/tag-test-of-another-discriminant/**` (`tsconfig.json`, `input.ts`, `refused.ts`, `constants.ts`) | test fixture | T-P6-158 (KPI TSL-C3) | hand-written (not upstream code): `x._tag === "…"` on values of unions that `kind` or `ok` discriminates: narrowed (a local, a field, a tuple member, an element), declared at a variant with each nil, a member shared with a union discriminated by `_tag`, each run in Node by the test and `#guard`ed on the emitted Lean; the tests on the whole union, refused; module constants for the reference run | delivered (T-P6-158) |
