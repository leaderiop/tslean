# `packages/translate/test/fixtures/recursive-function-through-a-constant/**` (`tsconfig.json`, `held.ts`, `input.ts`, `endless.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/recursive-function-through-a-constant/**` (`tsconfig.json`, `held.ts`, `input.ts`, `endless.ts`) | test fixture | T-P6-350 (KPI TSL-C3) | hand-written (not upstream code): module constants whose initialiser runs a function that another constant holds. In `input.ts` a constant `c…` calls a recursive function (through a constant, one of `held.ts`, an optional one, an alias, a parameter, `reduce`) or meets a loop or a throw, and is refused; a constant `k…` only holds one or does not reach the call, is run in Node by the test and `#guard`ed on the emitted Lean. `endless.ts`: a recursion that never ends, refused | delivered (T-P6-350) |
