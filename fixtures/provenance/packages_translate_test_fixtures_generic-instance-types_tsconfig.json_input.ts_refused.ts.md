# `packages/translate/test/fixtures/generic-instance-types/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/generic-instance-types/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-767 (KPI TSL-C3) | hand-written (not upstream code): generic functions at a type argument that is narrower than the constraint: functions of fewer parameters or a smaller result, one kind or some kinds of a union, a nil that is always or never there, and fields, tuple members, elements and nested records of these. Each is compiled by Lean and compared with Node's value. `refused.ts`: a text, a list, a tuple or a function where an object type asks for a member it has, and members of a list that take its elements at a wider type | delivered (T-P6-767) |
