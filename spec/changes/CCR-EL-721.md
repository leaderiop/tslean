---
date: 2026-12-30
task: T-P6-721
---

CCR-EL-721 — T-P6-721 (TSL-S1; EL-COMP-008): `eval` of a text that only reads leaves the functions and classes of its file in the program. `TSL-E253` refused all of them for `eval("n")` in one function, although such a text writes no name: that needs an assignment, `++`, `--`, `delete`, or a parenthesis, for the head of a loop or for an `eval` that sees the names of the file. A call can be hidden (a template, `Symbol.hasInstance`) and run another text, which sees the global names alone; a text with a template is refused all the same. What the text hands out can be written by the code around it. For that nothing changes: the state of the module (`TSL-E244`), the refusal of what holds state, and the entry on writes whose target is not shown judge it as before.

## spec/components/008-tsl-diagnostics.md

CCR-EL-721 — T-P6-721: the row of `TSL-E253`.
