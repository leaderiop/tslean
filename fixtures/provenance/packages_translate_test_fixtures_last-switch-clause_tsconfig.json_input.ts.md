# `packages/translate/test/fixtures/last-switch-clause/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/last-switch-clause/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-324 | hand-written (not upstream code): `switch` statements whose last clause has no `break` or no body, and whose `default` shares its body with labels before and after it, over numbers, texts, booleans, an optional number and the tag of a union, in a loop, nested, with a `try`, in a module constant; each function run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-324) |
