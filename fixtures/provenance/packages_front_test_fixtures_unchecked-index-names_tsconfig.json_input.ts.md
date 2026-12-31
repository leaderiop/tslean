# `packages/front/test/fixtures/unchecked-index-names/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/unchecked-index-names/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-90 (ADR-EL-006 clause (e); CCR-EL-368) | hand-written (not upstream code; `fromISO` and `offsetToSecs` follow the shapes of tempo@e80e7f2 `src/date.ts` and `src/common.ts`), `noUncheckedIndexedAccess` off: names bound to an index read, at uses that take `undefined` and at uses of the element a test guards, run in Node beside the emitted Lean, and one refused use of each kind (`TSL-E246`) | delivered (T-P6-90) |
