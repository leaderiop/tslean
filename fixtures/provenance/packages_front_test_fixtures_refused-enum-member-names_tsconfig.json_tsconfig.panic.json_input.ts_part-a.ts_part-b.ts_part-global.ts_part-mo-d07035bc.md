# `packages/front/test/fixtures/refused-enum-member-names/**` (`tsconfig.json`, `tsconfig.panic.json`, `input.ts`, `part-a.ts`, `part-b.ts`, `part-global.ts`, `part-module.ts`, `part-augment.ts`, `part-other.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/refused-enum-member-names/**` (`tsconfig.json`, `tsconfig.panic.json`, `input.ts`, `part-a.ts`, `part-b.ts`, `part-global.ts`, `part-module.ts`, `part-augment.ts`, `part-other.ts`) | test fixture | T-P6-205 (KPI TSL-C3) | hand-written (not upstream code): string enums that share a name with an enum refused for a number, with a member of one or with a library container, beside the uses of the refused enums; and enums in several files (scripts, `declare global`, `declare module`) whose collection the test makes panic | delivered (T-P6-205) |
