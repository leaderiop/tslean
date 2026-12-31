# `packages/cli/test/fixtures/analyze-class-objects/**` (`tsconfig.json`, `src/input.ts`, `src/money.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/cli/test/fixtures/analyze-class-objects/**` (`tsconfig.json`, `src/input.ts`, `src/money.ts`) | test fixture | T-P6-647 (KPI TSL-S8) | hand-written (not upstream code): functions with an `ensures` that is false only for an object of a class, as a parameter and inside a record, a list, an option and a union (a constructor that throws, a private one, a field initialiser, a derived class, a class of another module), beside functions whose fault has nothing to do with a class | delivered (T-P6-647) |
