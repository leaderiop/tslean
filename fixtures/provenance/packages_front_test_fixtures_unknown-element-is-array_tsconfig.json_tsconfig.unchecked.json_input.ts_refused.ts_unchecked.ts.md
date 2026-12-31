# `packages/front/test/fixtures/unknown-element-is-array/**` (`tsconfig.json`, `tsconfig.unchecked.json`, `input.ts`, `refused.ts`, `unchecked.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/unknown-element-is-array/**` (`tsconfig.json`, `tsconfig.unchecked.json`, `input.ts`, `refused.ts`, `unchecked.ts`) | test fixture | T-P6-173 (KPI TSL-C3) | hand-written (not upstream code): an element of `unknown[]` and a tuple member of type `unknown` read in place where `Array.isArray` narrowed it; `refused.ts` holds an element declared `any` or `object`, an element of an `any[]`, a computed tuple key and a string one the program does not fix, and a narrowing to another generic type; `unchecked.ts` the reads with `noUncheckedIndexedAccess` off | delivered (T-P6-173) |
