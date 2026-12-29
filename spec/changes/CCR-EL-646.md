---
date: 2026-12-29
task: T-P6-653
---

CCR-EL-646 — T-P6-653 (TSL-S2; EL-COMP-007 §10): a read whose object can inherit from a changed built-in object is refused where the source shows that something inherits from it, by the declarations of the library too, and has an entry where the source does not show the base, or the built-in object goes out of sight.

## spec/components/007-ownership-tier1.md

CCR-EL-646 — T-P6-653 (TSL-S2): §10 *An object can inherit from a changed built-in object* says which reads are touched, what the source shows, and what is assumed.
