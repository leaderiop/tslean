---
id: T-P6-602
title: "The TypeScript process is closed with SIGKILL, not SIGTERM, so it no longer writes `context canceled` now and then"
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
  - "scripts/lib/worker-result.mjs"
  - "scripts/tsl-census.mjs"
  - "tests/worker-result.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-602 — The TypeScript process is closed with SIGKILL, not SIGTERM

> **Filed 2026-12-29T04:44Z under PROTOCOL §16** (O3) by obj-O3-rev-409, on the coordinator's order. Owner: obj-O3-rev-409. Reviewer: ab8aa09ce4c03d8c2. It changes the function that T-P6-578 brings, so it lands after gate B.

## Goal
When the front end is done with its checker, the TypeScript process ends, also one that hangs, and writes nothing.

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
1. The process is closed with SIGKILL, inside the `close()` of the package, which first releases the snapshots. (Changed 2026-12-29: at first the end of the input alone was to end it. The coordinator asked that a process that hangs is ended too. SIGKILL does that without a limit, nothing can be written on it, and Windows stays as it is: `kill` ends a process there at once.)
2. The line is not filtered, and no row is loosened.
3. No process stays behind, also not after an error in the work or a process of ours that ends without `close()`.

## Acceptance criteria
- [ ] A row that is red on the old code each time, without a race: the process is sent SIGKILL and no other signal
- [ ] A process that does not see the end of its input is ended too, with a row
- [ ] Nothing half written stays behind: the process writes no file
- [ ] The trial again, 200 times under load, through the front end: the line never, the exit code 1 never, no process left
- [ ] The two rows that were red are green
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
