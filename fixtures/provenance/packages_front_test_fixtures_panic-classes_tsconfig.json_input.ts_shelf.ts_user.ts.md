# `packages/front/test/fixtures/panic-classes/**` (`tsconfig.json`, `input.ts`, `shelf.ts`, `user.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/panic-classes/**` (`tsconfig.json`, `input.ts`, `shelf.ts`, `user.ts`) | test fixture | T-P6-102 (ADR-EL-003; KPI TSL-C1) | hand-written (not upstream code): record classes with a constructor, a method, an accessor and a static method, and what uses each in its own module and in an importing one; `lower-panic.test.ts` injects a checker panic into each read of their collection | delivered (T-P6-102) |
