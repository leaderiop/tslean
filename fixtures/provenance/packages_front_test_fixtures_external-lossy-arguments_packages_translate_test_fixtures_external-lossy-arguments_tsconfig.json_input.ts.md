# `packages/front/test/fixtures/external-lossy-arguments/**`, `packages/translate/test/fixtures/external-lossy-arguments/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/external-lossy-arguments/**`, `packages/translate/test/fixtures/external-lossy-arguments/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-293 (CCR-EL-408, KPI TSL-S2) | hand-written (not upstream code): calls of an external over an operand whose encoding drops something the member may read (a fraction, a key order, a frozen state, a function), refused in the front fixture; in the translator's, pairs of calls with two results in Node, and functions whose run stops at such an operand | delivered (T-P6-293) |
