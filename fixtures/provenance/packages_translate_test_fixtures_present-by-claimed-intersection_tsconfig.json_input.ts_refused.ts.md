# `packages/translate/test/fixtures/present-by-claimed-intersection/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/present-by-claimed-intersection/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-253 (KPI TSL-C3) | hand-written (not upstream code): reads of a place `T \| undefined` (or `null`, or both) where a written type predicate claims an intersection with no TSIR shape, or a test leaves `T & {}` of a type parameter: a name, a field, an element, a member of a tuple, and the operand of a `!` | delivered (T-P6-253) |
