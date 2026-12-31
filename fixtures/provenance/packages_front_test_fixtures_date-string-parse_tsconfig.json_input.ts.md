# `packages/front/test/fixtures/date-string-parse/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/date-string-parse/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-55 (D-17, realm.8; EL-COMP-007 §10, CCR-EL-351) | hand-written (not upstream code; `fromIso` follows tempo@e80e7f2 `src/date.ts`'s `fromISO` after its match): `new Date(s)` and `Date.parse(s)` of a string (the forms `Date.new:parse` / `Date.parse`, located `a:realm.8.<name>.<n>`), a string literal union and a `string \| number` argument (`TSL-E214`) | delivered (T-P6-55) |
