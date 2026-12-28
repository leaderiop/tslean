---
date: 2026-12-28
task: T-P6-448
---

CCR-EL-479 — T-P6-448 (TSL-C3; EL-COMP-008 revision 1.138, EL-COMP-009 revision 1.46 §8.7, EL-COMP-010 revision 1.13 §4, §7): `verify`, `drt` and `analyze` end on a program with a type that many paths lead through (`type T0 = readonly [T1, T1]`, … for 30 levels). Its declarations are refused by name, the gate says what it did not compare, and the replay makes no such input. Nothing that Lean builds is refused

## spec/components/008-tsl-diagnostics.md

CCR-EL-479 — T-P6-448 (TSL-C3) adds a trigger of `TSL-E500`, no new code: a declaration with a type that Lean's compiler would write out in more than 1,179,645 parts. Lean rejected such a module, or did not end on it

## spec/components/009-drt-encoding.md

CCR-EL-479 — T-P6-448 (ADR-EL-014, TSL-S3): §8.7 *Types whose values are too large* (new): a parameter whose values would have more than 100,000 parts is drawn less deep, or its declaration is not run, and the report says which (`shallower`, `notRun`). The generator ran out of memory. No encoding changes

## spec/components/010-smt-analyzer.md

CCR-EL-479 — T-P6-448 (EL-COMP-009 revision 1.46): §4, a query declares only the records it names, and a record whose value has 2^26 - 1 records or more is not encoded; §7, an unbound parameter whose default has more than 100,000 parts is not replayed (`not replayed: …`). One such record took the answer from every function of its module. No report format change.
