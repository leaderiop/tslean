---
date: 2026-12-27
task: T-P6-382
---

CCR-EL-438 — T-P6-382 (TSL-C3; EL-COMP-005 revision 1.50 §2, §3): a tuple or a function type that repeats a part is written once in a TSIR document, and once in the Lean of a program. A chain of n types that mention the next one twice took 2^n nodes: 12 levels were 3.7 MB of TSIR and 5.8 MB of Lean, and 16 levels ended with an error. From 16 nodes on such a type is an `alias` named by its content, and an `abbrev` in `<Root>/Shapes.lean`; a smaller one keeps its text, and no program of the repository changes.

## spec/components/005-tsir-v0.md

CCR-EL-438 — T-P6-382 (TSL-C3) states in §3 and §2 the declarations of the types that are written once: a `tuple` or `fn` type of 16 nodes or more that repeats a part is an `alias` named by its content, so the size of a document no longer doubles with every level of such a type. No change of the format: `alias` was there. A document without one reads as before, and no document of a smaller type changes.
