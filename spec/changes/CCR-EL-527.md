---
date: 2026-12-28
task: T-P6-527
---

CCR-EL-527 — T-P6-527 (ADR-EL-014, TSL-S3): the start of an oracle has a time of its own. With a small `--timeout` a new process could use the limit before it was ready; the case that it was asked first counted as one without an end, and when that request was the one that closes a chunk, every verdict of the chunk was `harness`. An oracle that had answered and then ended could count as one that crashed at a case it had answered; its output is now read first. Tests: `packages/drt/test/endless-cases.test.ts`, `packages/cli/test/drt-gate.test.ts`

## spec/components/009-drt-encoding.md

CCR-EL-527 — T-P6-527: §8.5 *The start of the oracle* (new): each new process is first asked for a declaration that no oracle knows, with 60 s of its own; one that does not answer did not start in time, a `harness` failure of every request. A case that is asked alone is followed by a synchronization request, as a chunk is, so no case has the answer of the first request. The end of an oracle is judged when its output has been read.
