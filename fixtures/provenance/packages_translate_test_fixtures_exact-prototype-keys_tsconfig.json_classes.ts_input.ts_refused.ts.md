# `packages/translate/test/fixtures/exact-prototype-keys/**` (`tsconfig.json`, `classes.ts`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/exact-prototype-keys/**` (`tsconfig.json`, `classes.ts`, `input.ts`, `refused.ts`) | test fixture | T-P6-812 (KPI TSL-S2) | hand-written (not upstream code): an object of a class is held at an interface that does not name the class, and converted to a type with an optional name. `refused.ts`: the class has a method or a get accessor of that name, which Node finds. `input.ts`: it has none, or the value is a literal or a copy of own keys; each is run in Node and `#guard`ed on the emitted Lean | delivered (T-P6-812) |
