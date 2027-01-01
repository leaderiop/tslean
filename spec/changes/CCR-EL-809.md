---
date: 2027-01-01
task: T-P6-801
---

CCR-EL-809 — T-P6-801 (TSL-C3): a library function that hands out a part of a schema, or that runs a value, makes no schema wiring. `pipe(X, Struct.get("make"), Function.apply("a"))` ran the checks of `X` while the module loads, with no diagnostic. The functions that are known to run nothing are listed by function, no longer by module. No key, node or kind of the TSIR is added, and no version.

## spec/components/011-effect-adapter.md

CCR-EL-809 — T-P6-801: §6, which functions of the library may be given a schema in the initializer of a constant.
