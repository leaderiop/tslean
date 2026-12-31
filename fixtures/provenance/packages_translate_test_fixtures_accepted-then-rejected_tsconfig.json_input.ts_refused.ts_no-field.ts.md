# `packages/translate/test/fixtures/accepted-then-rejected/**` (`tsconfig.json`, `input.ts`, `refused.ts`, `no-field.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/accepted-then-rejected/**` (`tsconfig.json`, `input.ts`, `refused.ts`, `no-field.ts`) | test fixture | T-P6-296 (KPI TSL-C3) | hand-written (not upstream code): field writes on a `let` of a union whose member is known by its initialiser or a test, plain and compound, in loops, `try`, a lambda and a module constant, on fields of each kind; each function of `input.ts` run in Node by the test and `#guard`ed on the emitted Lean; `refused.ts` holds the writes with no known member, those another name may see and those after a `return`, `no-field.ts` the writes of a member every object has | delivered (T-P6-296) |
