# `packages/translate/test/fixtures/taken-nilable-elements/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/taken-nilable-elements/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-138 (KPI TSL-C3) | hand-written (not upstream code): the element `const x = xs.pop()` or `shift()` takes out of an owned local whose elements are `T \| undefined`, `T \| null` or `T \| null \| undefined`, each run in Node by the test and `#guard`ed on the emitted Lean; a tuple receiver, refused | delivered (T-P6-138) |
