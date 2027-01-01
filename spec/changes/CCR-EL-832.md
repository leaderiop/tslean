---
date: 2027-01-01
task: T-P6-813
---

CCR-EL-832 — T-P6-813: a class with a getter is accepted as a member of a union with a tag and of an intersection, as it is alone. Since T-P6-811 it was refused there TSL-E310 even where nobody reads the getter; before that the getter was a plain field of the record, which was false. Now the record has the fields of the class, and the getter is none of them. A read of the getter through the union or the intersection is refused, and so is a conversion to a type with an optional field of its name (T-P6-812).

## spec/components/007-ownership-tier1.md

§10, *A class with a getter*: where the record leaves the getter out, and what is refused.

§6, *What this refuses too much*: two forms of a right program that the rule of T-P6-812 refuses, and what a program can write instead. No rule changes.
