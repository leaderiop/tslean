---
date: 2027-01-02
task: T-P6-871
---

CCR-EL-870 — T-P6-871, Node is asked by a thread that stays whether it reads the files of a project (EL-COMP-009 §8.3): until now a Node was started for each project that a process opens. Only the thread's "every file is read" counts, and all else is asked of a Node that is started for it, so each answer is the one of before.

## spec/components/009-drt-encoding.md

CCR-EL-870 — T-P6-871: §8.3, the table of what runs code of the program: `packages/front/src/node-reads.ts` has a thread too, with fixed options and an empty `NODE_OPTIONS`, as its process has them. No text of the program runs in it.
