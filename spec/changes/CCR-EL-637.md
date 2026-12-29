---
date: 2026-12-29
task: T-P6-636
---

CCR-EL-637 — T-P6-636 (EL-COMP-013, EL-COMP-010): the program that answers for Lean is held against the trace of its build before it is asked.

## spec/components/013-tsl-report.md

CCR-EL-637 — T-P6-636: Lake believes the program `tsl-oracle` that lies in the build folder, so `drt` and `analyze` could compare with the answers of another one. Both compare it, its object files, their C and the compiled files of the modules with the hashes of their builds. A program whose trace names no object file that is there is refused too: nothing behind it was compared. `scripts/check-lean-axioms.mjs` compares what it loaded, as `verify` does.

## spec/components/010-smt-analyzer.md

CCR-EL-637 — T-P6-636: a `tsl-oracle` that its build did not make is no unavailable oracle: `analyze` has no result (exit 5) and writes no report.
