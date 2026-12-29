---
date: 2026-12-29
task: T-P6-610
---

CCR-EL-610 — T-P6-610 (TSL-S3; EL-COMP-009 §8; ADR-EL-014): the DRT runs the members of an exported class by themselves. Before, each stood under `notRun`, so a false statement about a member showed only where an exported function of the module used the class. A method and a get accessor run on an object that the constructor makes on both sides, from drawn arguments, never on a record drawn field by field. It also runs a declaration that takes a function: the request holds three answers and a text, and both sides call the declaration with a function that picks one by the text and all its arguments. Each function's row names what no case shows of it. Tests: `packages/cli/test/drt-blind-spots.test.ts`, `packages/drt/test/handed.test.ts`, `packages/translate/test/oracle-class-members.test.ts`.

## spec/components/009-drt-encoding.md

CCR-EL-610 — T-P6-610: §8: how a member of a class runs, and which do not, in place of "a member is not run"; §8.6: the blind spots "class members" and "functions that a caller hands in"; §8: a member that writes its object is a divergence; §7.3 and §8.7: the answers of a function, the text that its pick starts from, and `notCompared`, in place of "no function values"; §8.7: the cases that hold a record of an untagged union are counted, since such a value may belong to no member.

## spec/behaviors/006-p4-drt.md

CCR-EL-610 — T-P6-610: only the members that no case can call are a blind spot; a parameter that is a function gets one that answers by all its arguments.

## spec/behaviors/007-p5-library-adapters.md

CCR-EL-610 — T-P6-610: a static accessor that gives an Effect runs by itself.

## spec/decisions/014-differential-random-testing-gate.md

CCR-EL-610 — T-P6-610: the Decision says what a parameter that is a function gets; an amendment says why it needs no form of its own.
