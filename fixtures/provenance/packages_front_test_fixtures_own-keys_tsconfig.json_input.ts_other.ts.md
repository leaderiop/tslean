# `packages/front/test/fixtures/own-keys/**` (`tsconfig.json`, `input.ts`, `other.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/own-keys/**` (`tsconfig.json`, `input.ts`, `other.ts`) | test fixture | T-P6-839 | hand-written (not upstream code): matches of regular expressions that get, or do not get, to `Object.keys`, `Object.values` or `Object.hasOwn` of an `unknown`, by every way through functions, containers and another module, and values from outside that are asked the same | delivered (T-P6-839) |
