# `packages/front/test/fixtures/merged-enum-refused-part/**` (`tsconfig.json`, `tsconfig.panic.json`, `input.ts`, `global-a.ts`, `global-b.ts`, `augmented.ts`, `augmenting.ts`, `panic.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/merged-enum-refused-part/**` (`tsconfig.json`, `tsconfig.panic.json`, `input.ts`, `global-a.ts`, `global-b.ts`, `augmented.ts`, `augmenting.ts`, `panic.ts`) | test fixture | T-P6-200 (KPI TSL-C3) | hand-written (not upstream code): string enums declared in two parts, in one file, in two scripts or in a `declare module` block, one part of which holds a number or `1e999`, which are refused `TSL-E114` or `TSL-E218` at every use, beside the same enums in one part and merged enums of strings alone | delivered (T-P6-200) |
