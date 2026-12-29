---
date: 2026-12-29
task: T-P6-598
---

CCR-EL-598 — T-P6-598 (TSL-S3; EL-COMP-009 §7.4, §8.1): a value of any depth is compared, or is outside for a limit that has a name. A record in a record of 700 levels ended a DRT run with a stack overflow, at 1,500 it was "a protocol violation", and at 3,000 each call waited a minute for an answer that Node had dropped. Our walks over a value use no stack; what Node cannot pass between two threads is `node-stack`, and what Lean does not write out is `lean-depth`, a new reason. Tests: `packages/drt/test/deep-values.test.ts`, `packages/tsir/test/deep-values.test.ts`

## spec/components/009-drt-encoding.md

CCR-EL-598 — T-P6-598: §7.4: a value too deep for Node's structured clone is `node-stack`; the `null` that Lean writes at its 10,001st level is `lean-depth`. §8.1: the bucket `outside` names it.

## spec/behaviors/006-p4-drt.md

CCR-EL-598 — T-P6-598: `lean-depth` is among the reasons of `outside`.
