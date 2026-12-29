---
date: 2026-12-29
task: T-P6-628
---

CCR-EL-634 — T-P6-628 (EL-COMP-010 §7): `analyze` no longer calls the counterexample of a method a fault of ts-lean. Before, the replay asked Node for an export named `Class.member`, which there is none of, and reported the failure as a finding. Now a method, a get accessor and a declaration that takes a function are not run, since a model has no value for such an input; and where Node finds no function of the name among the exports, that is no finding. The row says why. Tests: `packages/cli/test/analyze-lean-replay.test.ts`, `packages/smt/test/replay-rules.test.ts`.

## spec/components/010-smt-analyzer.md

CCR-EL-634 — T-P6-628: §7: "What Node cannot call", and the skip `not replayed: <why>` of the Lean side.
