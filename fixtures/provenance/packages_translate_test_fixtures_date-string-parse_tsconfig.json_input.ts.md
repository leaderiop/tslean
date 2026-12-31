# `packages/translate/test/fixtures/date-string-parse/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/date-string-parse/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-55 (D-17, realm.8; CCR-EL-351) | hand-written (tempo@e80e7f2's `fromISO` shape among them): `new Date(s)`, `Date.parse(s)` and a local getter of a parsed date, translated over `variable [TsLean.JsDate.Zone]` and `#guard`ed per zone of T-P6-54's matrix against Node runs with `TZ` set (the zones' offset tables are `packages/translate/test/fixtures/date-local-time/zones.json`) | delivered (T-P6-55) |
