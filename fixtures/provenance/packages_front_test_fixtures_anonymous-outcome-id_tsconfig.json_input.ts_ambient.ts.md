# `packages/front/test/fixtures/anonymous-outcome-id/**` (`tsconfig.json`, `input.ts`, `ambient.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/anonymous-outcome-id/**` (`tsconfig.json`, `input.ts`, `ambient.ts`) | test fixture | T-P6-36 (KPI TSL-S2) | hand-written (not upstream code): module-level destructuring declarations (`const [a, b]`, a nested object pattern with a rest, `var [r]` twice, `const []`, `const {}`) beside a constant named `anonymous`, and two ambient destructuring declarations. Each pattern's outcome row has its own id `v:<rel>#{<names>}@<line>:<column>`, never `v:<rel>#anonymous` | delivered (T-P6-36) |
