# `packages/cli/test/fixtures/analyze-lean-replay/**` (`tsconfig.json`, `src/m.ts`, `fake-oracle.mjs`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/cli/test/fixtures/analyze-lean-replay/**` (`tsconfig.json`, `src/m.ts`, `fake-oracle.mjs`) | test fixture | T-RUN-03 (D-06 Decisions 6 and 7, CCR-EL-198) | one function whose `ensures` is false at a known input (`wrong`) and one correct function (`right`), with a JSON-lines oracle stand-in that answers a scripted wrong value for `wrong`: the TS/Lean disagreement is a translation-divergence finding while the verdict stays the TS side's; hand-written, not derived from the corpus | delivered (T-RUN-03) |
