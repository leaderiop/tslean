# `packages/translate/test/fixtures/constant-false-tag-cast/**` (`tsconfig.json`, `input.ts`, `dropped.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/constant-false-tag-cast/**` (`tsconfig.json`, `input.ts`, `dropped.ts`) | test fixture | T-P6-232 (KPI TSL-C3) | hand-written (not upstream code): module constants whose initialiser takes a record to a type that says a tag, by a cast or by a type predicate, in every form that lands, names, drops or reads it. `lied…`: the record has another tag, each refused (`TSL-E502`) and rejected by Lean when emitted unchecked; `true…` and `kept…` (a false claim nothing asks about): each run in Node by the test and `#guard`ed on the emitted Lean. `dropped.ts`: a function that gives a value called at `() => void`, refused for that (`TSL-E512`) and not for its result | delivered (T-P6-232) |
