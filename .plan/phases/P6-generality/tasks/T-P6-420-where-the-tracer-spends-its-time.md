---
id: T-P6-420
title: "A run under the tracer takes about twice as long (28.8 s against 14.9 s for one verify): measure where the time goes, before any repair"
phase: P6
lane: process
status: dropped
owner: obj-O3-375
claimed_at: 2026-12-27T21:06Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/lib/test-record-trace.c"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-420 — Where the tracer spends its time

> **Filed 2026-12-27T19:50Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
Numbers that say which stops of the tracer cost what, and whether a repair is worth ending every record once.

## Why
One `ts-lean verify` took 28.8 s traced and 14.9 s plain, one run each. Every file that runs alone pays that.

## Read first
- `scripts/lib/test-record-trace.c`, `runAlone` in `scripts/lib/test-record.mjs`.

## Instructions
1. Several runs each, at a low load; the number of stops per call; the time for the log and for reading it.
2. Change nothing: a change of the tracer ends every record.

## Acceptance criteria
- [x] The numbers and a proposal, in the handoff log

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T21:31Z — obj-O3-375 — claimed → review
- **What was measured:** one `ts-lean verify --gate --project` of a project with one function, with copies of the tracer outside the repository. Nothing in the repository was changed. Three interleaved rounds each; means, in seconds.

  | Variant | load 27 to 41 | load 19 to 26 |
  |---|---|---|
  | no tracer | 16.9 | 15.2 |
  | tracer, no call selected (forks and signals only) | 17.3 | not run |
  | the two stops of each selected call, nothing read | 21.5 | 17.8 |
  | the tracer as it is | 28.9 | 23.4 |
  | the tracer, a path not resolved again (below) | not run | 18.8 |

- **Where it goes:** 452,600 selected calls, so 905,000 stops. They make 21,800 different records: 95 % of the calls say what the log already holds. In the second series the stops took 2.6 s and the work in them 5.6 s. Most of that work is resolving the links of a path (`resolve`), at the exit of the call.
- **Who asks:** each `lean` looks for every module of its imports in the folders of LEAN_PATH in turn, and the toolchain is the last one. 189,700 calls are looks at files that are not there, 107,500 are opens that succeed.
- **Proposal:** remember a call by kind, answer, flags and path as written, and skip the work when the same one was recorded since the last call that changed a name (create, link, rename, remove, make a folder, mount). In the scratch copy the extra time fell from 8.2 to 3.5 s. Its log had every record of the present tracer; it had two more, `/proc/self/fd/14` and `16`, whose numbers differ from run to run. That is one pair of logs, no proof.
- **What must be shown before it is used:** a change of names by a process outside the run is not seen by the memory (nor, today, by a path already resolved); a call of another process whose current folder differs has another path as written, as it is made absolute first; rows for each kind of change of a name, and mutants.
- **Cost:** a change of the tracer ends every record once (14,219 s of run time at the last count). So it is worth landing only together with another change that does, such as the key commits of T-P6-409, or not alone.
- **Not measured:** other files than a verify. One with few file calls gains little.

**2026-12-30, a091-successor-2: review → dropped, by the coordinator's decision.** Its proposal, a call that is remembered until a name changes, was built and measured as T-P6-712 and dropped there: the tracer took 33 % less processor time over 21 test files, but it is only 8 % of their time, and the files as a whole got no cheaper (529.6 s before, 529.3 s after). The numbers are in the handoff log of T-P6-712.
