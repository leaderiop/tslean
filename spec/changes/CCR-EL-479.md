---
date: 2026-12-28
task: T-P6-448
---

CCR-EL-479 — T-P6-448 (TSL-C3; EL-COMP-008 revision 1.138, EL-COMP-009 revision 1.46 §8.7, EL-COMP-010 revision 1.13 §4, §7, EL-COMP-013 revision 1.36 §1.2, §5): `verify`, `drt` and `analyze` end on a program with a type that many paths lead through (`type T0 = readonly [T1, T1]`, … for 30 levels). What Lean gives up on (heartbeats, recursion depth) is refused by name and the rest is built once more, the gate says what it did not compare, and the replay makes no such input. A report has a limit for each value and in all (EL-COMP-009 §5), and one that cannot be written leaves the findings on the terminal and exit code 1. Nothing that Lean builds is refused

## spec/components/008-tsl-diagnostics.md

CCR-EL-479 — T-P6-448 (TSL-C3) adds a trigger of `TSL-E500`, no new code: a declaration that Lean gave up on, which `verify` and `analyze` leave out before they build once more, and one with a type that Lean's compiler would write out in more than 8,388,606 parts, which only guards the memory: nothing of a fourth of that size was seen to build. Lean rejected the whole module, or used more memory than the machine gave it

## spec/components/009-drt-encoding.md

CCR-EL-479 — T-P6-448 (ADR-EL-014, TSL-S3): §8.7 *Types whose values are too large* (new): a parameter whose values would have more than 100,000 parts is drawn less deep, or its declaration is not run, and the report says which (`shallower`, `notRun`). The generator ran out of memory. §5: a large value in a report has its equal parts written once, and is cut when it is still too long, which it says. No encoding changes

## spec/components/010-smt-analyzer.md

CCR-EL-479 — T-P6-448 (EL-COMP-009 revision 1.46): §4, a query declares only the records it names, and a record whose value has 2^26 - 1 records or more is not encoded; §7, an unbound parameter whose default has more than 100,000 parts is not replayed (`not replayed: …`), and a report has a limit for each value and for all of them, where nine functions with a parameter of 15 levels ended the run with no report. One such record took the answer from every function of its module. No report format change.

## spec/components/013-tsl-report.md

CCR-EL-479 — T-P6-448 (TSL-C3; EL-COMP-008 revision 1.138): §1.2 *What Lean gives up on* (new): a declaration that passes a limit Lean counts is refused by name and the project is built once more without it; it took the answers of its whole module. §5: a proof that names a refused declaration says so. No report format change
