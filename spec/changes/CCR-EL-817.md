---
date: 2027-01-01
task: T-P6-236
---

CCR-EL-817 — T-P6-236 (TSL-C3): one text has no limit of its own in the run of a module constant, and the constant has one budget, 80000 steps, where it had 500000 and another one for its texts, the reading of 10000 bytes. A text of more than 1200 bytes was refused as `TSL-E502` whatever read it. The budget is set by time, some 5 s of processor in Lean for the dearest constant (up to 9 with the time of the system on a loaded machine), and a constant past it is refused with a text of its own: it is too dear to check, and nothing is said against its value. A text of more than 64 bytes that the run of a constant reads is printed in pieces of 8, which the kernel reads in a third of the time; any other long text stays in pieces of 64, which Lean elaborates at any length. Some small tables that were accepted are too dear now and are refused, each measured at 3 to 8 s of processor at the new limit: `toSorted` with a function over more than 27 numbers (60 before). So were a `new Set` of more than 123 texts and a `Map` of more than 125 number keys, until CCR-EL-830 and CCR-EL-831. With both, and with keys that are all different, the limits are 465 texts of six letters in a `Set` and 373 in a `Map` with number values, and some 1100 whole numbers in a `Set` (1115 in the worst order for the sort, 1146 in no order, 1471 sorted; 196 where all are negative literals, by the depth of the `do` block) and 679 in a `Map`. A table with one key twice keeps the old form and about the old limit: 137 texts or 129 numbers in a `Set`, 123 numbers in a `Map`. A concatenation of more than 32 parts counts the copies that its emitted term makes, and each level of a concatenation counts its own depth. No code is added.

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

## spec/components/008-tsl-diagnostics.md

CCR-EL-817 — T-P6-236: the row of `TSL-E502` has the one budget, its text and the sizes that reach it.
