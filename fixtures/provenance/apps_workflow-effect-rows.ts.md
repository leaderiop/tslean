# `apps/workflow-effect-rows.ts`

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `apps/workflow-effect-rows.ts` | app | T-BLT-22 (D-03 §6, EL-COMP-011 §4 and §7; finding C03.20; not a qadi port) | the Effect adapter's rows as a corpus module: a typed `lookup` (a `_tag` union `LookupError` of `NotFound` and `TooLarge`, each failure a fresh literal widened by `as LookupError`, an ASSUMED cast) and one export per row, `Effect.succeed`, `fail`, `sync`, `map`, `flatMap`, `catchTag`, `catch`, `result`, `option`, `all` and `gen`, 12 functions with no refusal. Its `pkg:` libCalls are the `form: null` evidence the test-only adapter goldens held before T-P5-03b lifted TSL-E400 (`effect-adapter-golden.test.ts`, `form-migration.test.ts`). Its functions return Effect values, which have no tsl-value/0 codec, so the DRT gate lists them as not run (EL-COMP-011 §2, T-P5-03c). No clock, no IDs, no randomness; hand-written | planned |
