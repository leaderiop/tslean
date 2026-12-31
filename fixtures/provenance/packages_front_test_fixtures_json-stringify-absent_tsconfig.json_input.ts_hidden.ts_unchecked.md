# `packages/front/test/fixtures/json-stringify-absent/**` (`tsconfig.json`, `input.ts`, `hidden.ts`, `unchecked/`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/json-stringify-absent/**` (`tsconfig.json`, `input.ts`, `hidden.ts`, `unchecked/`) | test fixture | T-P6-94 (EL-COMP-011 §12; CCR-EL-370) | hand-written (not upstream code): `JSON.stringify` calls that answer `undefined` for some argument or replacer (`TSL-E214`; `TSL-E100` to `TSL-E103`, `TSL-E246`, `TSL-E305` where the type or the index read is refused first) and calls that always answer a string (the form or the opaque external), each run in Node by the test; `unchecked/` has `noUncheckedIndexedAccess` off | delivered (T-P6-94) |
