# `packages/front/test/fixtures/port-operation-contract/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/port-operation-contract/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-72 (EL-COMP-007 §9 R-External, EL-COMP-011 §5, CCR-EL-331) | hand-written (not upstream code): one declaration per shape of a value handed to a port operation: a record, a record among primitives, through a class-form static accessor (`kept*`, accepted under the recorded ASSUMED port contract), only primitives, an option of one or a function (`kept*`, nothing assumed), and a function value of unknown body that is no port operation call (`refused*`: a parameter, a local, an operation read out of the port as a value; `TSL-E309`); read by `packages/front/test/port-operation-contract.test.ts` | delivered (T-P6-72) |
