# `packages/translate/test/fixtures/getter-of-a-variant/**` (`tsconfig.json`, `classes.ts`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/getter-of-a-variant/**` (`tsconfig.json`, `classes.ts`, `input.ts`, `refused.ts`) | test fixture | T-P6-813 (KPI TSL-S2) | hand-written (not upstream code): a class with a getter is a member of a union with a tag, or of an intersection. `refused.ts`: each function finds the getter in Node. `input.ts`: none asks for it, or a spread copies own keys only; each is run in Node and `#guard`ed on the emitted Lean | delivered (T-P6-813) |
