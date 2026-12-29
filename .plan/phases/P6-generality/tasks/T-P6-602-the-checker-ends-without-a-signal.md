---
id: T-P6-602
title: "The TypeScript process is ended by the end of its input, not by a signal too, so it no longer writes `context canceled` now and then"
phase: P6
lane: process
status: claimed
owner: obj-O3-rev-409
claimed_at: 2026-12-29T04:44Z
size: S
priority: normal
depends_on: [T-P6-578]
human_gate: null
touches:
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/ended-checker.test.ts"
  - "packages/front/test/support/ended-checker.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-602 — The TypeScript process is ended by the end of its input, not by a signal too

> **Filed 2026-12-29T04:44Z under PROTOCOL §16** (O3) by obj-O3-rev-409, on the coordinator's order. Owner: obj-O3-rev-409. Reviewer: ab8aa09ce4c03d8c2. It changes the function that T-P6-578 brings, so it lands after gate B.

## Goal
When the front end is done with its checker, the TypeScript process ends with 0 and writes nothing.

## Why
On GitHub (run 52439998428, 886be9a79) two rows were red for one line in stderr, `context canceled`: `packages/cli/test/verify-shipped-build.test.ts` and `tests/recorded-tsir-faults.test.ts`. It is in many local logs too, so a user of `verify` sees it now and then.

**The program** is `tsc --api` of TypeScript 7.0.2, which is written in Go and shares our stderr. **The moment** is `close()` of its JavaScript client (`dist/api/syncChannel.js`): it closes the input of the process and sends SIGTERM right after it. The end of the input is enough: the process ends by itself, with 0. When the signal is seen first, it reports its own cancellation and ends with 1. Tried here at a load of 50, each on a new process:

| How it is ended | times | exit code 0 | the line |
| --- | --- | --- | --- |
| `close()` | 200 | 195 | 5 |
| the input is closed, no signal | 260 | 260 | 0 |
| SIGTERM alone | | it did not end within a minute | 0 |

No answer is lost by it: `close()` comes after the last answer.

## Instructions
1. The end of the input ends the process, and it gets no signal from us.
2. The line is not filtered, and no row is loosened.
3. No process stays behind, also not after an error in the work or a process of ours that ends without `close()`.

## Acceptance criteria
- [ ] A row that is red on the old code each time, without a race: the process ends with 0, and was sent no signal
- [ ] The trial again, 200 times under load, through the front end: the line never, 0 always, no process left
- [ ] The two rows that were red are green
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
