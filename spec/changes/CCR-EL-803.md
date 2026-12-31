---
date: 2027-01-01
task: T-P6-249
---

CCR-EL-803 — T-P6-249 (TSL-C3): a spread argument of a port operation with a rest parameter is accepted (`port.op(a, ...xs)`), which `TSL-E214` refused. The arguments of such a call are packed as those of any call of the program. No key, node or kind of the TSIR is added, and no version; the `args` of a `libCall` of a port operation with a rest parameter hold one list where they held its items.

## spec/components/005-tsir-v0.md

CCR-EL-803 — T-P6-249: §6.1, the site of an argument of a port operation: the list of a rest parameter lands at the parameter.

## spec/components/011-effect-adapter.md

CCR-EL-803 — T-P6-249: §5, the assumed contract reads the elements of the list; §10, the lowering of a port operation and of a static accessor, and its emission.
