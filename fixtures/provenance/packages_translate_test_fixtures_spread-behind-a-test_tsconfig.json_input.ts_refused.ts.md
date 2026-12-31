# `packages/translate/test/fixtures/spread-behind-a-test/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/spread-behind-a-test/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-790 (KPI TSL-C3) | hand-written (not upstream code): object literals that spread `a && b`, in each position, for each falsy value of `a`, and with sources that throw different errors; each function of `input.ts` run in Node by the test at four arguments and `#guard`ed on the emitted Lean. `refused.ts`: an `a` that is never falsy and calls (`TSL-E214`), a base that may be no record, and the literals whose type requires a key that a falsy `a` leaves out (`TSL-E500`), run in Node to show that the key is not there | delivered (T-P6-790) |
