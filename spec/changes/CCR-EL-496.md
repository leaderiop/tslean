---
date: 2026-12-28
task: T-P6-469
---

CCR-EL-496 — T-P6-469 (TSL-S2; EL-COMP-013 revision 1.41 §2.3, §3, §4): the report says what a PROVEN does not cover: a caller that passes a value of another type than the declared one, a function that no comparison with Node reached, and an instance or an implicit argument that the printed statement leaves out. The audit refuses a name that Lean does not read back from the printed text.

## spec/components/013-tsl-report.md

CCR-EL-496 — T-P6-469 (what a PROVEN does not cover): three things that the report was silent about. §4 *The caller* and the entry `c:callers`: a theorem holds for callers that pass values of the declared types, and TypeScript does not check that at run time; `mayEnter({ name: "x", blocked: 0 })` answers `false` in Node, against a PROVEN `mayEnter user = pure !user.blocked`. §2.3: the row of a function says whether a comparison with Node reached it, and why not. §3 *What a statement does not show*: an instance, a constant or an implicit argument that Lean's notation leaves out is named. §1.3: the audit refuses a name that Lean's parser does not read back from the printed text. No older entry changes
