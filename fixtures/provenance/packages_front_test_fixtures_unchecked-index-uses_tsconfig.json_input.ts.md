# `packages/front/test/fixtures/unchecked-index-uses/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/unchecked-index-uses/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-88 (ADR-EL-006 clause (e); CCR-EL-364) | hand-written (not upstream code; `iso8601` follows the shape of tempo@e80e7f2 `src/iso8601.ts`, with a shorter pattern), `noUncheckedIndexedAccess` off: index reads at the uses JavaScript defines on `undefined`, run in Node beside the emitted Lean, and one use of each kind that needs the element or is typed from it (`TSL-E246`) or has no conversion form (`TSL-E214`) | delivered (T-P6-88) |
