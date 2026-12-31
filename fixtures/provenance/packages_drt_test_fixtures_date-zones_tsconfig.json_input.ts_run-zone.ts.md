# `packages/drt/test/fixtures/date-zones/**` (`tsconfig.json`, `input.ts`, `run-zone.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/drt/test/fixtures/date-zones/**` (`tsconfig.json`, `input.ts`, `run-zone.ts`) | test fixture | T-P6-54 (realm.8; CCR-EL-314) | hand-written: a Date program over plain numbers that reads local time (tempo's `addDay`/`monthEnd` shapes among them) and the one-zone DRT runner `run-zone.ts` that `packages/drt/test/date-zones.test.ts` starts once per zone, in a process whose `TZ` and `TSL_ZONE` are the zone's | delivered (T-P6-54) |
