# `packages/front/test/fixtures/effect-brand/**` (`tsconfig.json`, `accepted.ts`, `refused.ts`, `tsconfig.added.json`, `added.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/effect-brand/**` (`tsconfig.json`, `accepted.ts`, `refused.ts`, `tsconfig.added.json`, `added.ts`) | test fixture | T-P6-827 (KPI TSL-C1) | hand-written (not upstream code). `refused.ts`: each use of a brand's constructor that is no call of `Brand.nominal`, one to a line. `accepted.ts`: a constant that holds a `Brand.nominal`, an arrow function and an object, handed to code that the model does not run. `added.ts`: a program that adds a signature to the constructor | delivered (T-P6-827) |
