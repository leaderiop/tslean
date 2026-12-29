---
date: 2026-12-29
task: T-P6-313
---

CCR-EL-613 — T-P6-313 (TSL-S3; EL-COMP-009 §8.6, §8.7; ADR-EL-014): in every second case of the DRT Node is called with the equal objects of the arguments made one object. A program that writes one of them, or compares two, and that no refusal stops, gave the same answer on both sides in every case, for all objects of an input were apart. In half of the cases every second record has its keys in the opposite order, which the type allows and no request says. The report counts the cases in a situation, and says of a divergence how Node was called. Tests: `packages/drt/test/blind-spots.test.ts`, `packages/cli/test/drt-blind-spots.test.ts`

## spec/components/009-drt-encoding.md

CCR-EL-613 — T-P6-313: §8.7: *Aliases* and *Key orders*, in place of the statement that no object is reachable twice; §8.6: `situations`, `calledWith` and the blind spot "argument aliasing"; §5: no request holds the envelope.

## spec/behaviors/006-p4-drt.md

CCR-EL-613 — T-P6-313: the arguments of every second Node call are shared, in place of trees only.

## spec/decisions/014-differential-random-testing-gate.md

CCR-EL-613 — T-P6-313: the amendment that brings shared references back, as a matter of the Node call.
