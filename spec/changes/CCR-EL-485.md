---
date: 2026-12-28
task: T-P6-459
---

CCR-EL-485 — T-P6-459 (O9; EL-COMP-010 revision 1.13 §7): a comparison with Lean or with Node that did not happen is said on the terminal, with its cause and the way out. The report of `analyze` gains `summary.translatorFailure` when the translator threw. No exit code changes.

## spec/components/010-smt-analyzer.md

CCR-EL-485 — T-P6-459 (O9): §7: stdout says how many counterexamples Lean was compared on, and why not for the others; before, only the report file did. A translator that throws is recorded too (`summary.translatorFailure`). No exit code changes.
