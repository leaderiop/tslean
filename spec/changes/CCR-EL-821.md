---
date: 2027-01-01
task: T-P6-809
---

CCR-EL-821 — T-P6-809 (TSL-C3): a schema that is made from the fields of another without some of them, `X.mapFields((fields) => ({ ...Struct.omit(fields, ["a"]), b }))`, is schema wiring (`typeOnly`). It was refused TSL-E401, because a name of the program was given to a function of Effect; `Struct.omit` and `Struct.pick` only copy members. A getter in the object keeps its code. No key, node or kind of the TSIR is added, and no version.

## spec/components/011-effect-adapter.md

CCR-EL-821 — T-P6-809: §6, what `Struct.omit` and `Struct.pick` read.
