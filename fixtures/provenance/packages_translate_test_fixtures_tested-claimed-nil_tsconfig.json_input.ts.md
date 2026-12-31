# `packages/translate/test/fixtures/tested-claimed-nil/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/tested-claimed-nil/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-191 (KPI TSL-C3) | hand-written (not upstream code): functions that only test a value (its truthiness, `===` / `!==`, `typeof`, an operand of `&&` / `||` / `??`, a `switch`) which a written type predicate claims is a nil or a literal, true or false of the value, held in a local, a field, a tuple member, an array element or a unit of a string; each is run in Node by the test and `#guard`ed on the emitted Lean: Node's value, or a model failure where a false claim to a nil is read | delivered (T-P6-191) |
