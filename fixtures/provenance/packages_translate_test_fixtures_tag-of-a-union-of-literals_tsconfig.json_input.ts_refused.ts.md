# `packages/translate/test/fixtures/tag-of-a-union-of-literals/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/tag-of-a-union-of-literals/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-338 (KPI TSL-C3) | hand-written (not upstream code): records whose tag is typed as several literals, at a tagged union; each function of `input.ts` run in Node by the test and `#guard`ed on the emitted Lean at each tag, a false claim as a model failure; `false…` constants refused (`TSL-E502`) and rejected by Lean when emitted. `refused.ts`: where the conversion is refused (`TSL-E512`) | delivered (T-P6-338) |
