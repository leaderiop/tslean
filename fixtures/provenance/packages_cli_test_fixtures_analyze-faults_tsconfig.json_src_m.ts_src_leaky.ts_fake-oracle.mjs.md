# `packages/cli/test/fixtures/analyze-faults/**` (`tsconfig.json`, `src/m.ts`, `src/leaky.ts`, `fake-oracle.mjs`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/cli/test/fixtures/analyze-faults/**` (`tsconfig.json`, `src/m.ts`, `src/leaky.ts`, `fake-oracle.mjs`) | test fixture | T-RUN-03 (D-06 Amendment A1, CCR-EL-198) | modules that leave a runner fault (an unhandled rejection, an uncaught timer exception, timers firing 15 to 600 ms after the call returned) beside leak-free controls, with a faithful JSON-lines oracle stand-in so the only difference the gate or replay can see is the fault; the 600 ms timer pins the settle bound's documented limit; hand-written | delivered (T-RUN-03) |
