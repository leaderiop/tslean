---
date: 2027-01-01
task: T-P6-818
---

CCR-EL-831 — T-P6-818 (TSL-C3): in the text of a module constant, a `new Map(entries)` and a `new Set(values)` whose keys are numbers are emitted as `JsMap.ofNumbersM` and `JsSet.ofNumbersM`. They are equal to `JsMap.ofEntriesM` and `JsSet.ofValuesM` for every list, failures included, by theorems in the library, and where all keys are different whole numbers Lean sorts them once instead of comparing every pair. So a constant over a `Set` of 900 such numbers is accepted, where CCR-EL-817 refused one of 130 as `TSL-E502`. A table with a number twice, NaN, an infinity, -0 or a fraction is made and counted with the plain form, as before. Functions are emitted as before.

The limits of a table in a constant that CCR-EL-817 names, a `new Set` of more than 123 texts and a `Map` of more than 125 number keys, held until CCR-EL-830 and this record. With both, and with keys that are all different, they are 465 texts of six letters in a `Set` and 373 in a `Map` with number values, and some 1100 whole numbers in a `Set` (1115 in the worst order for the sort, 1146 in no order, 1471 sorted; 196 where all are negative literals, by the depth of the `do` block) and some 670 in a `Map` (666 to 678 in no order, by the values). A table with one key twice keeps the old form and about the old limit: 137 texts or 129 numbers in a `Set`, 123 numbers in a `Map`.

Note on `toSorted` with a function, not built (2027-01-01): no real program is known that needs more than 27 numbers. Measured in prototypes without proofs, a whole file with `(a, b) => a - b`, in thousand million user instructions, Lean 4.34.0; the budget allows about 18, an empty file takes 1.5:

| | 27 numbers | 60 numbers |
|---|---|---|
| today | 10.0 | 65.1 |
| the calls of the comparator alone, on every ordered pair | 4.6 | 36.8 |
| the check of the signs alone, with the signs as text | 8.4 | 58.0 |
| the text of those signs, contained in the row above | 2.9 | 9.2 |
| A: the calls, and a check that walks the signs and the ranks side by side | 5.1 | 38.6 |
| B: the comparator recognised as `a - b`, the numbers sorted once | 1.6 | 2.0 |

B takes 4.7 for 300 numbers. Calls and check both grow faster than the pairs; for the check the cause is that each sign is looked up by its position in a list, for the calls it is not known. All pairs are asked because a comparator that is no order has to be refused. First step: B, for `a - b` and `b - a` over whole numbers in the text of a constant, by `stableSort` and a theorem for every list; NaN, fractions and differences past the safe integers keep the form of today (the prototype does not test the differences). Second step: A, for every other comparator, which moves the limit to about 45 numbers; past that the calls have to become cheaper.

## spec/components/015-jscollections-semantics.md

CCR-EL-831 — T-P6-818: the paragraph of §1 on tables in a constant names the two forms for numbers and the keys that they leave to the plain ones.

## spec/components/008-tsl-diagnostics.md

CCR-EL-831 — T-P6-818: the row of `TSL-E502` has the sizes of a `new Set` of numbers that reach the budget, with and without a key that takes the plain form.
