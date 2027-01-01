---
date: 2027-01-01
task: T-P6-355
---

CCR-EL-805 — T-P6-355: `const o = { length: n }; Array.from(o, f)` was refused, though the program shows that `o` has no index. `Array.from` now takes an object that it reads by index when that object is exact (EL-COMP-007 §6), whether it is written at the call or has a name.

## spec/components/007-ownership-tier1.md

CCR-EL-805 — T-P6-355: §6, R-Exact: `Array.from` of an object with a `length` is an operation that asks for an exact value.

## spec/components/008-tsl-diagnostics.md

CCR-EL-805 — T-P6-355: the row `TSL-E305` names `Array.from(o, f)` of a parameter. It was `TSL-E214`.

## spec/components/013-tsl-report.md

CCR-EL-805 — T-P6-355: §3: an object read by index is no longer among what nothing has; the callback is run on each index below the `length` of any such object.
