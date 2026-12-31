# `packages/front/test/fixtures/optional-tag-is-no-variant/**` (`tsconfig.json`, `input.ts`, `union-last.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/optional-tag-is-no-variant/**` (`tsconfig.json`, `input.ts`, `union-last.ts`, `refused.ts`) | test fixture | T-P6-337 (KPI TSL-C3) | hand-written (not upstream code): records whose tag may be absent beside a union whose variant has the same other field, written in place, named, generic, nested and in a list, made with and without the tag; variants that land in a record whose tag may be absent, a nil, a text, an enum, a union of kinds or `unknown`; each function run in Node by the test and `#guard`ed on the emitted Lean. `union-last.ts`: the records are written before the union; `refused.ts`: records cast to a union they name no variant of (`TSL-E512`) | delivered (T-P6-337) |
