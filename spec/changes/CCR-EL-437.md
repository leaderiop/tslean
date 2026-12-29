---
date: 2026-12-28
task: T-P6-371
---

CCR-EL-437 — T-P6-371 (D-33; ADR-EL-025, Proposed): the modules of `packages/front/src` are in nine layers that import in one direction (values, source, types, ownership, scope, questions, expressions, statements, module), and no value import is in a cycle. The recursions of the type mapper and of the lowering go through the two contexts. `tests/import-layers.test.ts` holds the table and fails on a cycle, on an import against it and on a file in no layer; it and the test of the translator (ADR-EL-026) read the imports from the syntax tree with one reader. No admitted, refused, lowered or reported program changes

## spec/behaviors/007-p5-library-adapters.md

CCR-EL-437 — T-P6-371: BEH-EL-025's closed set of adapter modules gains `packages/front/src/adapters/effect-types.ts` (what the front-end adapter says of a type or a declaration, with no lowering) and `packages/front/src/adapters/effect-syntax.ts` (what it reads of a syntax node), moved out of `packages/front/src/adapters/effect.ts` so that the type mapper does not import the lowering. The core seams are the same files.

## spec/invariants.md

CCR-EL-437 — T-P6-371: INV-EL-021's adapter gains `packages/front/src/adapters/effect-types.ts` (what the front-end adapter says of a type or a declaration, with no lowering) and `packages/front/src/adapters/effect-syntax.ts` (what it reads of a syntax node), moved out of `packages/front/src/adapters/effect.ts` so that the type mapper does not import the lowering. The core seams are the same files.

## spec/traceability.md

CCR-EL-437 — T-P6-371: the BEH-EL-025 row gains `packages/front/src/adapters/effect-types.ts` (what the front-end adapter says of a type or a declaration, with no lowering) and `packages/front/src/adapters/effect-syntax.ts` (what it reads of a syntax node), moved out of `packages/front/src/adapters/effect.ts` so that the type mapper does not import the lowering. The core seams are the same files.
