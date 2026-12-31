# `packages/translate/test/fixtures/json-parse-of-a-tag/**` (`tsconfig.json`, `input.ts`, `no-union.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/json-parse-of-a-tag/**` (`tsconfig.json`, `input.ts`, `no-union.ts`, `refused.ts`) | test fixture | T-P6-340 (KPI TSL-C3) | hand-written (not upstream code): texts parsed and cast to a variant of a union (`JSON.parse(s) as A`), alone, in a field, an optional field, a list, a nilable or another variant, its tag a text or a boolean; each function run in Node by the test and `#guard`ed on the emitted Lean, with the tag and with another one or none (a model failure). `no-union.ts`: a record whose tag is a plain field, whose value is Node's; `refused.ts`: records with a literal field (`TSL-E100`) and module constants (`TSL-E502`) | delivered (T-P6-340) |
