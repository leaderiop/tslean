---
date: 2027-01-01
task: T-P6-848
---

CCR-EL-854 — T-P6-848: the screen names all that a theorem is given and every kind of thing that it assumes, and says it where the theorem says nothing. Until now the row of `three = pure 5 → three = pure 4` read `PROVEN` and no more; the premise stood in the report file only. All realm assumptions had the same words, "nobody has changed the built-in objects, and nothing else runs meanwhile", so the full stack and the greatest sizes of the engine were on no screen; each has words of its own now. A statement that compares by `∈` or `List.Nodup` did not get the remark on what "equal" means in the model; it does now. And `verify` ended with an internal error, without a report, when a theorem assumed something of code outside the model and Lean printed that over several lines: the id of the entry had line breaks, which the table of the families did not know. A report has two new fields of a theorem, `inputs` and `never`; one without them is read as before.

## spec/components/013-tsl-report.md

§3: the id of an assumption is one line, `inputs`, `never`, the words of the assumptions on the screen, and the comparisons that count for `equates`.
