---
date: 2026-12-27
task: T-P6-351
---

CCR-EL-465 — T-P6-351 (TSL-C3; EL-COMP-008 revision 1.139): a module constant is stated at the error type of the functions it holds, and refused (`TSL-E500`) when they throw at two.

## spec/components/008-tsl-diagnostics.md

CCR-EL-465 — T-P6-351 (TSL-C3) adds a trigger to `TSL-E500`, no new code: a module constant whose functions throw at two types. A constant that holds a function which throws a declared type is stated at that type; it was stated at `TslValue`, and Lean rejected the module.
