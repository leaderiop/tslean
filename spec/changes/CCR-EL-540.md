---
date: 2026-12-28
task: T-P6-540
---

CCR-EL-540 — T-P6-540 (ADR-EL-014, D-06 A1): the wait for a stopped thread counts the time of that thread. `drt` and `analyze` gave it up when their whole process had used 1 s of processor time; beside a busy thread a healthy worker was given up too, and where Node has no `process.execve` a good run ended by SIGKILL. Test: `packages/drt/test/left-threads.test.ts`

## spec/components/009-drt-encoding.md

CCR-EL-540 — T-P6-540: §8.5 *A thread that does not stop*: the 1 s is processor time of the thread itself; where nobody says it, 10 s of the process.
