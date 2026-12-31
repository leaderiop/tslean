# `packages/translate/test/fixtures/claimed-nil-constant/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/claimed-nil-constant/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-180 (KPI TSL-C3) | hand-written (not upstream code): module constants whose initialiser casts a union to one variant, to a kind or to some kinds, or reads a local, a constant, a field, a tuple member, an array element or a unit of a string that a written type predicate claims is a nil, true or false of the value, where it lands at the nil, at the option its place holds, or is only tested; the constants the translator emits are `#guard`ed with Node's values, and without the reference run Lean rejects the refused ones | delivered (T-P6-180) |
