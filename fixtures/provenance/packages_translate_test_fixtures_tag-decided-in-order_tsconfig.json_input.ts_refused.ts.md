# `packages/translate/test/fixtures/tag-decided-in-order/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/tag-decided-in-order/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-346 (KPI TSL-C3) | hand-written (not upstream code): object literals at a tagged union whose tag a conditional spread decides, beside sources that throw, call, or hold a function; each function of `input.ts` run in Node by the test at eight arguments and `#guard`ed on the emitted Lean with its value or its first error, a false claim of a tag as a model failure; `falseConstant` refused (`TSL-E502`) and rejected by Lean when emitted. `refused.ts`: more than 64 ways (`TSL-E214`), and a spread value that may have a key of the variant (`TSL-E305`) | delivered (T-P6-346) |
