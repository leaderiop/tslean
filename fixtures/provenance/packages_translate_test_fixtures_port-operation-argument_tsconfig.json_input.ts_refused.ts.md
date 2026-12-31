# `packages/translate/test/fixtures/port-operation-argument/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/port-operation-argument/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-240 (KPI TSL-C3) | hand-written (not upstream code): functions that call the operations of one port with arguments of another type than their parameters (a variant, a wider record, an option, a list, a function, an Effect, a rest parameter, an omitted argument), each run in Node over a port that records what it is given and `#guard`ed on the emitted Lean. `refused.ts`: arguments with no conversion | delivered (T-P6-240) |
