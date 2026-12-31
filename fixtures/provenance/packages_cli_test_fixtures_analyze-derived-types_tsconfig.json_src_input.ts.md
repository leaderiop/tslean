# `packages/cli/test/fixtures/analyze-derived-types/**` (`tsconfig.json`, `src/input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/cli/test/fixtures/analyze-derived-types/**` (`tsconfig.json`, `src/input.ts`) | test fixture | T-P6-647 (KPI TSL-S8) | hand-written (not upstream code): functions with an `ensures` that is false only for an object that no constructor makes, whose type TypeScript derives from a class (an interface that extends it, `InstanceType` of a class expression, an intersection, an alias), beside functions of plain object types | delivered (T-P6-647) |
