---
date: 2026-12-29
task: T-P6-657
---

CCR-EL-647 — T-P6-657 (TSL-S3; EL-COMP-009 §8; ADR-EL-014): a class that extends one of the program and writes no constructor has the function `Class.constructor` in the TSIR. It passes its arguments to the constructor of the base and then runs the initialisers of the class in order, as JavaScript does. An initialiser may read `this` only as a field of the base; another use, and a base whose constructor is refused, refuse the function and not the class. `new` of such a class stays refused (`TSL-E205`). So the DRT and `throw-free` call the members of these classes. A class of which no code gives a field its value (`readonly x!: number`) has no constructor there still: the DRT does not run its members (T-P6-659), and `throw-free` fills the fields of an object with drawn values, where the source shows that no code of the class would do it, and counts these members as "fields filled". Tests: `packages/front/test/derived-class-constructor.test.ts`, `packages/cli/test/derived-class-constructor.test.ts`, `packages/translate/test/throw-free-compared.test.ts`, `packages/translate/test/throw-free-classes.test.ts`.

## spec/components/009-drt-encoding.md

CCR-EL-647 — T-P6-657: §8: the model has a constructor for a class that writes none and extends another, and none for a class of which no code gives a field its value.
