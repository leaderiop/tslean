# `packages/translate/test/fixtures/index-of-a-literal-text/**` (`tsconfig.json`, `tsconfig.unchecked.json`, `tsconfig.refused.json`, `input.ts`, `unchecked.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/index-of-a-literal-text/**` (`tsconfig.json`, `tsconfig.unchecked.json`, `tsconfig.refused.json`, `input.ts`, `unchecked.ts`, `refused.ts`) | test fixture | T-P6-228 (KPI TSL-C3) | hand-written (not upstream code): elements, `length` and `for…of` of texts the checker types as a literal, a union of literals, an `enum` member or an alias of one (with `noUncheckedIndexedAccess` on and off), each run in Node by the test and `#guard`ed on the emitted Lean; for its refusals, constants that read an element through a predicate that is wrong about it | delivered (T-P6-228) |
