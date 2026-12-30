---
date: 2026-12-30
task: T-P6-678
---

CCR-EL-667 — T-P6-678 (EL-COMP-010 §6, §7, EL-COMP-009 §8.8): `analyze` confirms a counterexample only with values that the declared types have. The TSIR says `num` for `1 | 2` and `str` for a template type, and a right function of such a parameter was REFUTED with `NaN` or `""`; the front end now says beside the TSIR what these types have (`declaredValues`), the solver looks inside them, and a value of which nobody can say it leaves the row `unconfirmed` with the reason. No call of a constructor or a static method is tried whose `//@ requires` was not read, and no function whose own was not read is replayed; this holds for a block directly above the function or the member (T-P6-681 has the rest). The comparison of a project with Node draws arguments of the declared types. This takes back the limit that CCR-EL-650 named. The TSIR and every theorem are as before. Tests: `packages/cli/test/analyze-declared-values.test.ts`, `packages/front/test/declared-values.test.ts`, `packages/smt/test/declared-values.test.ts`, `packages/drt/test/declared-values.test.ts`, `packages/tsir/test/declared-values.test.ts`.

## spec/components/010-smt-analyzer.md

CCR-EL-667 — T-P6-678: §6: the string bound covers a template type; §7: an input has values of the declared types, and breaks no `requires` that was not read.

## spec/components/009-drt-encoding.md

CCR-EL-667 — T-P6-678: §8.8: the drawn inputs are those of the declared types.
