# `packages/front/test/fixtures/claimed-element-types/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/claimed-element-types/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-301 (EL-COMP-011 §12; CCR-EL-411) | hand-written (not upstream code): ES library calls no form models whose declared types JavaScript does not keep (`TSL-E214`; most answer `false` in Node where the declared type decides `true`), calls another rule refuses, and calls whose declared types are facts (extracted) |
