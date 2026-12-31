# `packages/translate/test/fixtures/unnamed-union-across-modules/**` (`tsconfig.json`, `types.ts`, `shared.ts`, `user.ts`, `twins.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/unnamed-union-across-modules/**` (`tsconfig.json`, `types.ts`, `shared.ts`, `user.ts`, `twins.ts`) | test fixture | T-P6-295 (KPI TSL-C3) | hand-written (not upstream code): records with a field of a union no type names (primitives, a record member, a tag, a union in a union, in a list, a map and a tuple) and two unions with a name, functions on them in one module, their callers in another (a result, an argument, a function passed as a value, a field, a constant, a tuple) and in a third that declares the same types again in another order, each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-295) |
