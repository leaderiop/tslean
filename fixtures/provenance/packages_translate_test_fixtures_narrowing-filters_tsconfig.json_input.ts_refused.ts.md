# `packages/translate/test/fixtures/narrowing-filters/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/narrowing-filters/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-134 (KPI TSL-C3) | hand-written (not upstream code): `filter` and `find` by an inferred or a written type predicate over unions of primitives (also with a `Date`, an array or a record), tagged unions and options, some predicates false, each run in Node by the test and `#guard`ed on the emitted Lean; narrowings the model does not have, for their refusals | delivered (T-P6-134) |
