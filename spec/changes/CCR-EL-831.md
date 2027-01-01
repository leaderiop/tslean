---
date: 2027-01-01
task: T-P6-818
---

CCR-EL-831 — T-P6-818 (TSL-C3): in the text of a module constant, a `new Map(entries)` and a `new Set(values)` whose keys are numbers are emitted as `JsMap.ofNumbersM` and `JsSet.ofNumbersM`. They are equal to `JsMap.ofEntriesM` and `JsSet.ofValuesM` for every list, failures included, by theorems in the library, and where all keys are different whole numbers Lean sorts them once instead of comparing every pair. So a constant over a `Set` of 900 such numbers is accepted, where CCR-EL-817 refused one of 130 as `TSL-E502`. A table with a number twice, NaN, an infinity, -0 or a fraction is made and counted with the plain form, as before. Functions are emitted as before.

## spec/components/015-jscollections-semantics.md

CCR-EL-831 — T-P6-818: the paragraph of §1 on tables in a constant names the two forms for numbers and the keys that they leave to the plain ones.

## spec/components/008-tsl-diagnostics.md

CCR-EL-831 — T-P6-818: the row of `TSL-E502` has the sizes of a `new Set` of numbers that reach the budget, with and without a key that takes the plain form.
