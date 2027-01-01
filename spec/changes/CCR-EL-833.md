---
date: 2027-01-01
task: T-P6-450
---

CCR-EL-833 — T-P6-450 (TSL-C3; EL-COMP-008, EL-COMP-016): a tuple type that Lean's compiler would write out in more than 589,823 parts (19 levels of `type T0 = readonly [T1, T1]`) is a structure with the fields `fst` and `snd`, and no product. `verify` builds a program with 30 such levels; until now its declarations were refused (`TSL-E500`) or given up by Lean. The refusal stays for function types, for library types, and for a tuple in a record that the tuple itself mentions. No smaller tuple changes.

## spec/components/008-tsl-diagnostics.md

CCR-EL-833 — T-P6-450: the section *Tuples that are too large for a product* is new: the rule, what `fst` and `snd` hold, and `set_option maxHeartbeats 1000000 in` before a codec or an entry of the oracle that takes such a structure apart, never before a function of the program. `TSL-E500` names a tuple no longer, but one that leads back to the record which holds it. What counts is what stands in the Lean text; a large tuple of functions may still be given up by Lean; the terms of `JSON.stringify`, of `JSON.parse` and of the operands of external calls bind a repeated part once.

## spec/components/016-construct-coverage.md

CCR-EL-833 — T-P6-450: the row `TupleType` names the second form.
