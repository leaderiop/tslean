# `packages/translate/test/fixtures/constants-of-a-type/**` (`tsconfig.json`, `uses.ts`, `unrelated.ts`, `two.ts`, `generic.ts`, `places.ts`, `tsconfig.claims.json`, `claims.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/constants-of-a-type/**` (`tsconfig.json`, `uses.ts`, `unrelated.ts`, `two.ts`, `generic.ts`, `places.ts`, `tsconfig.claims.json`, `claims.ts`) | test fixture | T-P6-279, T-P6-305, T-P6-398 (KPI TSL-C3) | hand-written (not upstream code): every use of a type with a constant in a module with no union, beside a file that nothing imports with a union of such a member; types with two constants, in unions told apart by either; instances of a generic type; which properties are constants (no number, no `null`, none that is optional); what a type predicate says of a constant; each function run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-279) |
