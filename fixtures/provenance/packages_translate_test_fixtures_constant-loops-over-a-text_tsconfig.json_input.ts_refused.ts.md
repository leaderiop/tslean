# `packages/translate/test/fixtures/constant-loops-over-a-text/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/constant-loops-over-a-text/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-230 (KPI TSL-C3) | hand-written (not upstream code): module constants whose run goes through a text with `for…of` (pairs, halves of pairs, the empty text, `break`, `continue`, `return`, two loops, a text of 2700 units), each `#guard`ed on the emitted Lean against the value of Node; and four that are refused, of which the long text and the template of many parts are given to Lean unchecked as the control | delivered (T-P6-230) |
