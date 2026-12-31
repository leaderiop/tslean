# `packages/translate/test/fixtures/function-value-in-place/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/function-value-in-place/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-190 (KPI TSL-C3) | hand-written (not upstream code): functions no local holds (measured, tested, indexed, iterated, discarded, in a module constant) and functions a call takes or gives back in a `try` that carries locals, beside controls whose type a use fixes; each run in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-190) |
