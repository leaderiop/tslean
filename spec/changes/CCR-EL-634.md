---
date: 2026-12-29
task: T-P6-628
---

CCR-EL-634 — T-P6-628 (EL-COMP-010 §7): `analyze` no longer calls the counterexample of a method a fault of ts-lean. Before, the replay asked Node for an export named `Class.member`, which there is none of, and reported the failure as a finding. Now the replay target says first whether Node can call the declaration with a model's values. A method, a get accessor, a declaration that is not exported and one that takes a function cannot be: nothing runs and the row says why. Tests: `packages/cli/test/analyze-lean-replay.test.ts`, `packages/smt/test/replay-rules.test.ts`.

## spec/components/010-smt-analyzer.md

CCR-EL-634 — T-P6-628: §7: "What Node cannot call", and the skip `not replayed: <why>` of the Lean side.
