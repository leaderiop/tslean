---
date: 2026-12-29
task: T-P6-496
---

CCR-EL-587 — T-P6-496 (ADR-EL-014): a generated value has at most 200 levels, decided from the type. Before, the free stack of the engine decided which values were too deep, so one program and seed could give two reports. The report states the limit, and says when the engine had no stack left all the same. Test: `packages/drt/test/arbitrary.test.ts`, `packages/drt/test/run.test.ts`

## spec/components/009-drt-encoding.md

CCR-EL-587 — T-P6-496: §8.7 *Types whose values are too deep*: 200 levels; `shallowerReplies`, `shrinkEnded`.
