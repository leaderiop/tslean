# `packages/front/test/fixtures/overload-implementations/**` (`tsconfig.json`, `input.ts`, `refused/`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/overload-implementations/**` (`tsconfig.json`, `input.ts`, `refused/`) | test fixture | T-P6-93 (ADR-EL-001; KPI TSL-C3; CCR-EL-369) | hand-written (not upstream code; `format` and `parse` have the signatures of tempo@e80e7f2 `src/format.ts` and `src/parse.ts`, with a list for the options object and a named filter type): overload sets whose implementation has defaulted or destructuring parameters or an inferred result, run in Node beside the emitted Lean; `refused/`: the sets the implementation's own signature does not account for (`TSL-E230`) | delivered (T-P6-93) |
