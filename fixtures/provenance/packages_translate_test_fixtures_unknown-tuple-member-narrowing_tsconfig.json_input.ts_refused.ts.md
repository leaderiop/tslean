# `packages/translate/test/fixtures/unknown-tuple-member-narrowing/**` (`tsconfig.json`, `input.ts`, `refused.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/unknown-tuple-member-narrowing/**` (`tsconfig.json`, `input.ts`, `refused.ts`) | test fixture | T-P6-149, T-P6-173 (KPI TSL-C3) | hand-written (not upstream code): a member of type `unknown` of a tuple read in place at each kind the checker narrows it to, in a `?:`, an `if`, an `&&` and a lambda body, and read at a kind it does not hold, and (T-P6-173) a member and an element of `unknown[]` narrowed by `Array.isArray`; each run in Node by the test and `#guard`ed on the emitted Lean; `refused.ts` holds a read with no emission | delivered (T-P6-149) |
