---
date: 2026-12-29
task: T-P6-643
---

CCR-EL-641 — T-P6-643 (EL-COMP-010 §7, EL-COMP-005 §2, EL-COMP-009 §8): `analyze` and `drt` run the declaration that they judge. Before, the replay asked Node for the name of the declaration, and with `export { g as f }` beside an own `f` it ran `g`: a false "encoder bug" and a false "translation divergence", and a violation in `g` could confirm a counterexample of `f`. Now the front end reads the export lists of the module, and a declaration that the module does not export is not run. A member of an `export default class C` carries `defaultExport`, and Node is asked for `default.m`. Tests: `packages/cli/test/analyze-lean-replay.test.ts`, `packages/front/test/export-names.test.ts`, `packages/cli/test/drt-blind-spots.test.ts`.

## spec/components/005-tsir-v0.md

CCR-EL-641 — T-P6-643: §2: a member of a default class carries `defaultExport`, and its export is `default.m`.

## spec/components/009-drt-encoding.md

CCR-EL-641 — T-P6-643: §8: the export of a member of a default class.

## spec/components/010-smt-analyzer.md

CCR-EL-641 — T-P6-643: §7: "Node runs the declaration that is judged": the names come from the statements of the module, no longer from Node.
