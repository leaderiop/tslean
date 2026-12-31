# `packages/translate/test/fixtures/result-annotated-variant/**` (`tsconfig.json`, `alias-first.ts`, `union-first.ts`, `members.ts`, `holders-first.ts`, `holders-last.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/result-annotated-variant/**` (`tsconfig.json`, `alias-first.ts`, `union-first.ts`, `members.ts`, `holders-first.ts`, `holders-last.ts`) | test fixture | T-P6-208 (KPI TSL-C3) | hand-written (not upstream code): results, casts, lists, options, promises and fields annotated with the alias of a union's member and used as the union, in both orders of the declarations, members that name each other or are shared, and what holds a member or the union, declared before and after it; each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-208) |
