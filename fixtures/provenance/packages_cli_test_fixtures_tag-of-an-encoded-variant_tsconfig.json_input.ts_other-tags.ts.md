# `packages/cli/test/fixtures/tag-of-an-encoded-variant/**` (`tsconfig.json`, `input.ts`, `other-tags.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/cli/test/fixtures/tag-of-an-encoded-variant/**` (`tsconfig.json`, `input.ts`, `other-tags.ts`) | test fixture | T-P6-352 (KPI TSL-S2) | hand-written (not upstream code): functions that take or give a value at the type of one variant of a union, alone, in a field, an option, a list, a tuple and a map, with a string tag and a boolean one, and at a variant of two unions; `other-tags.ts` has exports of the same names whose values differ in the tag alone, is no program of the `tsconfig.json` and is never translated; read by `packages/cli/test/drt-tag-of-an-encoded-variant.test.ts`, which runs the first in Node against its own oracle (every case agrees) and the second against the same oracle (every function diverges) |
