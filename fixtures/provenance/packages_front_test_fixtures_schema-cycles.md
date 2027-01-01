# `packages/front/test/fixtures/schema-cycles/**`

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/schema-cycles/**` | test fixture | T-P6-802 (KPI TSL-S2) | hand-written (not upstream code): files with schemas of Effect that import each other, in forms that Node loads and in forms that it does not, each with `import { Schema }` and with `import * as S` | T-P6-802 |
