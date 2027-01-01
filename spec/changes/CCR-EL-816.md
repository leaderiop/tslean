---
date: 2027-01-01
task: T-P6-230
---

CCR-EL-816 — T-P6-230 (TSL-C3): a module constant whose run loops over a text with `for…of` is decided. The reference run goes through the text by its code points, as the emission does, and counts its bytes, a step for each unit and the depth of a list for each unit; the constant was refused as `TSL-E502` with the reason that the run does not know such a loop. A text past the depth stays refused.

## spec/components/008-tsl-diagnostics.md

CCR-EL-816 — T-P6-230: the row of `TSL-E502` names the loop over a text among what reaches the depth.
