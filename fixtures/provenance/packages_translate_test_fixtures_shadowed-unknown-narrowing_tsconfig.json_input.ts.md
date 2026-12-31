# `packages/translate/test/fixtures/shadowed-unknown-narrowing/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/shadowed-unknown-narrowing/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-188 (KPI TSL-C3) | hand-written (not upstream code): `unknown` locals whose Lean name needs guillemets (a parameter or a `const` that shadows another local, a `$` in the name), narrowed to each kind that has a payload in a `?:` and in an `if`; each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-188) |
