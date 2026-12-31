# `packages/front/test/fixtures/clock-reads/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/clock-reads/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-60 (H-18 / D-17; CCR-EL-361) | hand-written: `Date.now()` and `new Date()` where a read is evaluated once (tempo@e80e7f2's `date`/`sameDay` shapes among them) and where it is refused: a loop, a callback, a function value, a module constant | delivered (T-P6-60) |
