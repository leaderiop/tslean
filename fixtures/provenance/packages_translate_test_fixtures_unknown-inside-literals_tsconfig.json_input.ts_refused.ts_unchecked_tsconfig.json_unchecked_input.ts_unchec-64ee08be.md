# `packages/translate/test/fixtures/unknown-inside-literals/**` (`tsconfig.json`, `input.ts`, `refused.ts`, `unchecked/tsconfig.json`, `unchecked/input.ts`, `unchecked/refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/unknown-inside-literals/**` (`tsconfig.json`, `input.ts`, `refused.ts`, `unchecked/tsconfig.json`, `unchecked/input.ts`, `unchecked/refused.ts`) | test fixture | T-P6-204 (KPI TSL-C3) | hand-written (not upstream code): an `unknown` element, name, parameter, tuple member, field or property, read after a test and placed at an `unknown` place inside an object or tuple literal, a conditional or a function; each run in Node by the test and `#guard`ed on the emitted Lean; `unchecked/` is the same with `noUncheckedIndexedAccess` off; `refused.ts` holds the values that land at no `unknown` place, which stay refused | delivered (T-P6-204) |
