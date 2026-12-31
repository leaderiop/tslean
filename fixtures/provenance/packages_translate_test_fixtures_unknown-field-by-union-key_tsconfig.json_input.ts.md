# `packages/translate/test/fixtures/unknown-field-by-union-key/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/unknown-field-by-union-key/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-224 (KPI TSL-C3) | hand-written (not upstream code): a `const` object literal whose fields are `unknown`, all of them or one, read by a key of a union of its keys, whole and after `!== undefined`, `!== null`, `typeof` and `Array.isArray`, the same for fields of several kinds, of which a test leaves one or more (nils, primitives, records, tagged unions and their variants, maps, tuples, functions), and keys that a predicate that lies lets through, each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-224) |
