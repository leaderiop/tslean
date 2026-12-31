# `packages/front/test/fixtures/date-local-time/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/date-local-time/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-54 (H-17 / D-17, realm.8; EL-COMP-007 §10, CCR-EL-314) | hand-written (not upstream code; `addDay` and `monthEnd` follow tempo@e80e7f2 `src/addDay.ts`, `src/monthEnd.ts`): local getters, `getTimezoneOffset` and local setters on fresh and owned local `Date`s (forms, located `a:realm.8.<name>.<n>`), a local setter on a parameter (`TSL-E313`) and `new Date(y, m, …)` (`TSL-E214`) | delivered (T-P6-54) |
