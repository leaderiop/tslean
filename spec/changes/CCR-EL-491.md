---
date: 2026-12-28
task: T-P6-464
---

CCR-EL-491 — T-P6-464 (TSL-C3; D-05; EL-COMP-008 revision 1.137): an error of the translator itself refuses the declaration it is met in, `TSL-E599`, and the rest of the program is translated. It ended the run for the whole program. Every command that meets one says so on standard error and exits 4.

## spec/components/008-tsl-diagnostics.md

CCR-EL-491 — T-P6-464 registers `TSL-E599`: an error of the translator itself, met while it emits one declaration, refuses that declaration and no longer ends the run. No command passes over it.

## spec/components/010-smt-analyzer.md

CCR-EL-491 — T-P6-464: §7, a translator that throws is said on standard error and `analyze` ends with 4 (EL-COMP-008 §7, `TSL-E599`). An oracle that is missing for any other reason, and a program refused as a whole, keep exit code 0.
