---
date: 2026-12-27
task: T-P6-350
---

CCR-EL-464 — T-P6-350 (TSL-C3; EL-COMP-008 revision 1.138): a module constant is refused for recursion (`TSL-E502`) when its evaluation calls a recursive function, whatever holds it, and not when the call is not reached.

## spec/components/008-tsl-diagnostics.md

CCR-EL-464 — T-P6-350 (TSL-C3) states `TSL-E502` for recursion by what the evaluation of a module constant calls, no new code. `const held = down; const n = held(3) + 1` was emitted, and Lean rejected the module; one whose recursion never ends stopped the translator. A constant that reaches a recursive function by name and does not call it is no longer refused.
