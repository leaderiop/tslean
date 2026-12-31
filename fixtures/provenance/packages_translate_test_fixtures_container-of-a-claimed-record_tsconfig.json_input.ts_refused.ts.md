# `packages/translate/test/fixtures/container-of-a-claimed-record/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/container-of-a-claimed-record/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-225 (KPI TSL-C3) | hand-written (not upstream code): functions over a list, a tuple, an object, a function, a library call or a conditional made of a record that a written type predicate claims has more fields. `input.ts` uses only the fields the record is stored with, and each function is compared with Node in real Lean; the `changed*` ones are over a claim that also changes the type of a field the record has; each exported declaration of `refused.ts` but `kept` uses an added field through one of them and is refused there | delivered (T-P6-225) |
