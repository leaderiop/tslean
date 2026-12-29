---
date: 2026-12-29
task: T-P6-610
---

CCR-EL-610 — T-P6-610 (TSL-S3; EL-COMP-009 §8; ADR-EL-014): the DRT runs the members of an exported class by themselves. Before, each stood under `notRun`, so a false statement about a member showed only where an exported function of the module used the class. A method and a get accessor run on an object that the constructor makes on both sides, from drawn arguments, never on a record drawn field by field. Tests: `packages/cli/test/drt-blind-spots.test.ts`, `packages/translate/test/oracle-class-members.test.ts`.

## spec/components/009-drt-encoding.md

CCR-EL-610 — T-P6-610: §8: how a member of a class runs, and which do not, in place of "a member is not run"; §8.6: the blind spot "class members".

## spec/behaviors/006-p4-drt.md

CCR-EL-610 — T-P6-610: only the members that no case can call are a blind spot.

## spec/behaviors/007-p5-library-adapters.md

CCR-EL-610 — T-P6-610: a static accessor that gives an Effect runs by itself.
