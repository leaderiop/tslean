---
date: 2026-12-29
task: T-P6-639
---

CCR-EL-642 — T-P6-639 (EL-COMP-010 §7): a parameter that the function does not read is no "encoder bug" in `analyze`, whatever its type. Before, replay had a default for a number, a text, a list and a record only, and a counterexample of `(x: number, y?: number) => x - 1` was lost with a false reason. Now each type with a certain simplest value has a default, and where there is none the row says `not replayed` and why. Tests: `packages/smt/test/reify.test.ts`, `packages/cli/test/analyze-lean-replay.test.ts`.

## spec/components/010-smt-analyzer.md

CCR-EL-642 — T-P6-639: §7: the default of each type, and a function that can be left out.
