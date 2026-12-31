# `packages/translate/test/fixtures/narrowed-constant/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/narrowed-constant/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-172 (KPI TSL-C3) | hand-written (not upstream code): module constants whose initialiser reads a local, a field, a tuple member or an array element of a union that a written type predicate narrowed to one variant, to some variants or to kinds of a union of primitive members, true or false of the value, the tag of such a value, and options tested where they are held; the constants the translator emits are `#guard`ed with Node's values, and without the reference run Lean rejects exactly the refused ones | delivered (T-P6-172) |
