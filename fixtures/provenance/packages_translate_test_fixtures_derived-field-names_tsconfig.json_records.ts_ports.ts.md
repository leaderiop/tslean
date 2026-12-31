# `packages/translate/test/fixtures/derived-field-names/**` (`tsconfig.json`, `records.ts`, `ports.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/derived-field-names/**` (`tsconfig.json`, `records.ts`, `ports.ts`) | test fixture | T-P6-254 (KPI TSL-C3) | hand-written (not upstream code): records, variants, classes of data, ports and a record of services whose fields have the name of a constant Lean declares with a structure (`rec`, `casesOn`, `mk`, `below`, …), one of these with a prime after it, or `_root_`; written, read, updated, spread, narrowed, converted and passed in and out; read by the test of `packages/translate` and by `packages/cli/test/drt-derived-field-names.test.ts`, which runs each function in Node and in the compiled oracle | delivered (T-P6-254) |
