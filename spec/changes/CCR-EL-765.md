---
date: 2026-12-31
task: T-P6-267
---

CCR-EL-765 — T-P6-267 (TSL-C3; EL-COMP-011): the read of `_tag` of an `Option` or a `Result` of `effect` is the tag of the constructor of the Lean value. `o._tag === "Some"` was emitted as a field that the Lean type does not have, so Lean refused the module; each other read of the tag was refused.

## spec/components/011-effect-adapter.md

CCR-EL-765 — T-P6-267: §4: the read of `_tag` of an `Option` and a `Result`, and the refused read of a payload.
