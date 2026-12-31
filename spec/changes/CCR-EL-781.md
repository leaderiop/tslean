---
date: 2026-12-31
task: T-P6-778
---

CCR-EL-781 — T-P6-778 (TSL-S2; EL-COMP-007): a function that reads a local which gets a new value after the function is made is refused with TSL-E302 also where the function stands inside the assignment, and where a member of an array keeps it. Both were accepted, with the old value in Lean.

## spec/components/007-ownership-tier1.md

CCR-EL-781 — T-P6-778: §9, R-Capture: the assignment whose value holds the closure; what is consumed in place is what the catalogue lists as only called.
