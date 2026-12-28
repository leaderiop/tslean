---
id: T-P6-475
title: "A check that fills the memory of the solver ends the whole program: it is unknown, and the rest goes on"
phase: P6
lane: smt
status: review
owner: obj-O7
claimed_at: 2026-12-28T06:25Z
size: S
priority: normal
depends_on: [T-P6-470]
human_gate: null
touches:
  - "packages/smt/src/check.ts"
  - "packages/smt/src/z3-instance.ts"
  - "packages/smt/src/solve.ts"
  - "packages/smt/test/solver-memory.test.ts"
kpis: [TSL-S8]
adrs: [ADR-EL-015]
evidence: []
---

# T-P6-475 — A full memory costs one check, not the report

> **Filed 2026-12-28T06:25Z under PROTOCOL §16** by obj-O7, a slice of O7, from the review of T-P6-470.

## Goal
A check that needs more memory than the solver has is unknown with "out of memory" as its reason, and every other check gets its answer.

## Why
The WebAssembly memory of Z3 has 2 GiB. A search that filled it ended the process of Node, in the old code and after T-P6-470, and the user lost the report. The retry after a failed compilation of the program (T-P6-470) had no row.

## Read first
- `packages/smt/src/check.ts`, `packages/smt/src/z3-instance.ts`; the parameters `memory_max_size` and `memory_high_watermark_mb` of Z3

## Instructions
1. Give Z3 a limit of its own, well below 2 GiB, if its answer is clean when it is reached.
2. Where the program ends all the same, end the check and not the process. The checks that wait for that program go to a fresh one.
3. A row for the retry of the compilation.

## Acceptance criteria
- [x] A search and a script that fill the memory are unknown, and the next checks are answered.
- [x] No answer of a recorded script changes.
- [x] Each branch has a row that fails without it.

## Out of scope
- How much memory a check should need.

## Handoff notes

### 2026-12-28T06:25Z · obj-O7 · filed and claimed → review, head eec2284a0
Branch `tsl/O7-solver-out-of-memory`, one commit on f02aa03b9, the last head of T-P6-470.

**What Z3 5.2.0 does at its limits:**
| Limit | At the limit |
| --- | --- |
| none | the memory is full at 2 GiB; a thread ends in an error that nobody takes, and Node ends with code 7 |
| `memory_high_watermark_mb` | the search gives up, "max. memory exceeded", and the instance goes on; it is looked at only now and then, and with 1,024 one search went past it to the 2 GiB |
| `memory_max_size` | "out of memory", and the instance is not usable afterwards |

So both are set, 512 and 1,024 MB. The first is the ordinary end, at 386 to 770 MB in what I measured. The second holds where the first is not looked at in time, and while a script is read; the instance is then dropped. Checks that wait for a dropped instance start again on a fresh one. An error of a thread rejects the check that waits for it, where it ended the process before.

The reason in the report is "solver returned unknown: out of memory". The verdict `unknown` and the fields of the report stay.

**Checks.** 3,074 recorded scripts: 0 answers differ from the oldest code, at most 270 MB. `packages/smt` with `analyze` and `report`: 469 passed. Quick checks of the gate without `plan-state`: green. Mutants, each killed: no code for a full memory, no reason, waiting checks stay, instance not marked, no `onerror`, the 2 GiB message not known, a failed compilation kept.

**Not covered:** a script of 2,000,000 lines ends in "memory access out of bounds". It is a "solver error" as before; the instance is dropped and the next check is answered.
Not run: whole suites of the other packages.
