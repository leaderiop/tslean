---
date: 2026-12-28
task: T-P6-467
---

CCR-EL-494 — T-P6-467 (soundness; TSL-S2; EL-COMP-005 revision 1.53 §2.1; EL-COMP-007 revision 1.63 §9): an object that the program hands to a package, or to anything under `declare`, is handed to code nobody knows, which can run a function of the program on it. A constant that the program changed this way was proven unchanged.

## spec/components/005-tsir-v0.md

CCR-EL-494 — T-P6-467 (soundness; TSL-S2; ADR-EL-005): in §2.1 an object that the program hands to a package, or to anything under `declare`, is handed to code nobody knows. A package that keeps a function of the program and runs it on `K` was trusted, so `read()` was 1 in Lean and 2 in Node. A package function whose code was read stays known, by version and hash.

## spec/components/007-ownership-tier1.md

CCR-EL-494 — T-P6-467 (soundness; TSL-S2; EL-COMP-005 revision 1.53 §2.1): the entry of a module constant or a class in §9 names each function of a package that it is handed to by its name, and says that this function is assumed not to write it, or that its code was read.

## spec/behaviors/007-p5-library-adapters.md

CCR-EL-494 — T-P6-467 (soundness; TSL-S2; EL-COMP-005 revision 1.53 §2.1): the closed list of core seams of BEH-EL-025 gains `packages/front/src/lower/module-init.ts`, which asks the adapter whether a function of Effect that a constant is handed to is one whose code was read (`readFunctionAt`).

## spec/invariants.md

CCR-EL-494 — T-P6-467 (soundness; TSL-S2; EL-COMP-005 revision 1.53 §2.1): the core seams of INV-EL-021 gain `packages/front/src/lower/module-init.ts`, which asks the adapter which functions of Effect were read.

## spec/traceability.md

CCR-EL-494 — T-P6-467 (soundness; TSL-S2; EL-COMP-005 revision 1.53 §2.1): the row of BEH-EL-025 names `packages/front/src/lower/module-init.ts`, a core seam.
