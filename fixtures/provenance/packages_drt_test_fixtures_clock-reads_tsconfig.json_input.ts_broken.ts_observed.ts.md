# `packages/drt/test/fixtures/clock-reads/**` (`tsconfig.json`, `input.ts`, `broken.ts`, `observed.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/drt/test/fixtures/clock-reads/**` (`tsconfig.json`, `input.ts`, `broken.ts`, `observed.ts`) | test fixture | T-P6-60 (H-18 / D-17; CCR-EL-361) | hand-written: functions some of whose inputs read the clock, a wrong variant of one on a path that reads none, and what a module can see of `Date` while the runner observes it | delivered (T-P6-60) |
