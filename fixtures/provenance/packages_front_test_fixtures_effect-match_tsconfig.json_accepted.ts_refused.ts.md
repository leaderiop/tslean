# `packages/front/test/fixtures/effect-match/**` (`tsconfig.json`, `accepted.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/effect-match/**` (`tsconfig.json`, `accepted.ts`, `refused.ts`) | test fixture | T-P6-825 (KPI TSL-C1) | hand-written (not upstream code). `refused.ts`: each use of `Match` that is no `switch` of ours, one to a line. `accepted.ts`: a constant that holds a `Match.type`, an arrow function and an object, handed to code that the model does not run | delivered (T-P6-825) |
