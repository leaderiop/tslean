---
date: 2027-01-01
task: T-P6-848
---

CCR-EL-854 — T-P6-848: the screen says under which premises a theorem is proven, and that it says nothing where one of them never holds. Until now the row of `three = pure 5 → three = pure 4` read `PROVEN` and no more; the premise stood in the report file only. And `verify` ended with an internal error, without a report, when a theorem assumed something of code outside the model and Lean printed that over several lines (`∀ u, f u = pure ()` of a function without a result, in a longer form): the id of the entry had line breaks, which the table of the families did not know. No report that was written before changes.

## spec/components/013-tsl-report.md

§3: the id of an assumption is one line, what the row says of premises, and `never`.
