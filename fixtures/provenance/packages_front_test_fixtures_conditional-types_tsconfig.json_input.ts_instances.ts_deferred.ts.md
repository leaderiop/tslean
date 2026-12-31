# `packages/front/test/fixtures/conditional-types/**` (`tsconfig.json`, `input.ts`, `instances.ts`, `deferred.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/conditional-types/**` (`tsconfig.json`, `input.ts`, `instances.ts`, `deferred.ts`) | test fixture | T-P6-15 (ADR-EL-001; KPI TSL-C3) | hand-written (not upstream code): conditional types over a concrete check type, distributive over a union, with `infer`, recursive, as a generic interface's field and resolving to `never`; a generic function whose conditional parameters (written and aliased, with `infer`) and conditional result resolve at each monomorphized instance (`clock`, modelled on the generality census row tempo `guessPattern`); conditionals the checker leaves deferred (written in the body, plain and aliased) and an instance whose two call sites resolve one differently (`select`) | delivered (T-P6-15) |
