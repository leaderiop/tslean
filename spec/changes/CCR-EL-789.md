---
date: 2026-12-31
task: T-P6-327
---

CCR-EL-789 — T-P6-327 (accepted more): an interface whose only member is a string index signature is the string-keyed plain object that the type literal of the same members is, and a generic function that calls itself is extracted. The codes and their messages keep their meaning.

## spec/components/008-tsl-diagnostics.md

CCR-EL-789 — T-P6-327: `TSL-E104` no longer refuses `interface D { [k: string]: V }`; an interface with a numeric index signature, or with an index signature beside other members, stays refused, and the second says so. `TSL-E122`: a call that a generic makes of itself is resolved in each instance, with the type arguments of that instance. The generic "recurses polymorphically" when these calls lead to more than the instance cap (16) of different tuples. A call of itself with other type arguments stays refused where a parameter or the result of the generic has a conditional type.
