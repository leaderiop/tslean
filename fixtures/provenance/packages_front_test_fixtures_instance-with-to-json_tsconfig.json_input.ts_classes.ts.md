# `packages/front/test/fixtures/instance-with-to-json/**` (`tsconfig.json`, `input.ts`, `classes.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/instance-with-to-json/**` (`tsconfig.json`, `input.ts`, `classes.ts`) | test fixture | T-P6-395 (KPI TSL-S2) | hand-written (not upstream code): instances of classes with a `toJSON`, held at types that do not name it and given to `JSON.stringify`, and the forms that stay accepted: a copy, a class without the method, a static one | delivered (T-P6-395) |
