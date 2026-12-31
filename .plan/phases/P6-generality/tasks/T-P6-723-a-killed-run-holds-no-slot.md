---
id: T-P6-723
title: "A run of the queue that was killed outright holds no slot, and no script loses the end of its output"
phase: P6
lane: process
status: in-progress
owner: obj-O7-rev-421
claimed_at: 2026-12-30T19:06Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/heavy.mjs"
  - "scripts/lib/check-slots.mjs"
  - "scripts/lib/handed-over.mjs"
  - "scripts/lib/test-record-run.mjs"
  - "scripts/run-generators.mjs"
  - "scripts/gate-together.mjs"
  - "scripts/tests-of-packages.mjs"
  - "tests/handed-over.test.ts"
  - "scripts/lib/memory-scope.mjs"
  - "scripts/check-steps/README.md"
  - "tests/heavy-queue.test.ts"
  - "tests/check-slots.test.ts"
  - "tests/memory-scope.test.ts"
  - "tests/mutation-runner-calibration.test.ts"
  - "scripts/canary-known.mjs"
  - "scripts/check-lean-axioms.mjs"
  - "scripts/compare-outputs.mjs"
  - "scripts/gen-lean-tokens.mjs"
  - "scripts/gen-lookalikes.mjs"
  - "scripts/lib/output-worker.mjs"
  - "scripts/lib/shared-modules-run.mjs"
  - "scripts/lib/test-record.mjs"
  - "scripts/mutation-demo.mjs"
  - "scripts/qadi-census.mjs"
  - "scripts/qadi-pin.mjs"
  - "scripts/random-unions.mjs"
  - "scripts/spec-changes-compare.mjs"
  - "scripts/take-made.mjs"
  - "scripts/test-record.mjs"
  - "scripts/throw-free.mjs"
  - "scripts/tsl-census-against-node.mjs"
  - "spec/scripts/check-contracts.mjs"
  - "spec/scripts/check-doc-examples.mjs"
  - "spec/scripts/check-ir-doc.mjs"
  - "spec/scripts/check-source-maps.mjs"
  - "spec/scripts/check-subset-rules.mjs"
  - "vitest.config.ts"
  - "scripts/lib/end-of-output.mjs"
  - "tests/heavy-killed.test.ts"
  - "scripts/check-steps/51-lake-tslean-tests.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "spec/scripts/extraction-dashboard.ts"
  - "spec/scripts/verification-report.ts"
  - "tests/lean-canary.test.ts"
  - "tests/ts-canary.test.ts"
  - "tests/worker-result.test.ts"
  - "tests/made-record.test.ts"
  - "scripts/check-gate-readers.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-723 — A killed run holds no slot

> **Filed 2026-12-30T19:06Z under PROTOCOL §16** (O7) on the coordinator's order, from a finding of ae1bee9ebdd48c5d7.

## Goal
When `heavy.mjs` is killed outright, nothing of its run goes on, and its slot is free for the next one. Who waits for a slot sees at once what holds it.

## Why
On 2026-12-30 a suite was ended with TaskStop at about 19:26. Its slot for runs that stand back was held until about 20:04, and the next suite waited for nothing. What was left, all in state T (stopped), and the only members of `tsl-low-1990981-1b110c81.scope`:

| Process | Parent | Session | What it was |
|---|---|---|---|
| 2710567 | 1529 (`systemd --user`) | 1993335 | the tracer |
| 2710573 | 2710567 | 1993335 | `test-record-run.mjs … mutation-expr-s04.test.ts` |
| 2711009 | 2710573 | not recorded | its test worker |

- `heavy.mjs` (1990981) and the leader of the session (1993335) were gone. SIGTERM did nothing, SIGCONT ended them, and about 20 s later the slot was free.
- **From reading, not reproduced:** a signal to `heavy.mjs` ends the scope only when the command has exited and `heavy.mjs` still lives. When it is killed before that, its watchdog ends the process group of the command, not the scope. `killTree` stops all processes before it kills them, so its own death in between leaves them stopped.
- **Not known:** why the slot counted as live. The process groups of the three were not recorded.

**A second case, with another cause** (a92d7a85af4dcdf1b, 2026-12-30): `node -e "setInterval(() => {}, 1000)"` lived 26 hours after a plain `vitest` run of `tests/mutation-runner-calibration.test.ts`. The row "an aborted signal stops the worker's whole group …" starts a worker with a process group of its own. When its wait for the number of the grandchild fails, it throws before the lines that stop the group. T-P6-641 made that wait longer; the order is the same. From reading, not tried.

## Instructions (conditions of the coordinator, 2026-12-30)
1. Reproduce it first, in the closed box: `heavy.mjs` killed outright while its command has stopped children. Explain why the slot still counts as live. The repair follows from that.
2. Only a scope that our own queue made and recorded for that slot may be ended: the exact name of the unit from the record of the slot, and the recorded `heavy.mjs` proven dead by its number and its start time. In doubt nothing is ended, and the output names the slot and says how to free it.
3. Who waits for a slot says after a minute which run holds it, and in which state its processes are.
4. The row of the second case stops its worker whatever fails after the start.
5. No deliberate mistakes in code that ends processes outside the closed box.

## The end of an output (added by the coordinator, 2026-12-30)
T-P6-714 repaired the loss in the scripts that print a report. `low.mjs` had it too, and by reading `heavy.mjs` has it: the output of a suite passes through it, and `process.exit` drops what a late reader has not taken. The exit code stays right. In the list of T-P6-714 both stood as scripts that print a few lines, by a reason that was only read. So the kind is closed, not the place:

6. First show the loss in `heavy.mjs` with a late reader, then repair it.
7. One shared way to end a script after its output has been taken, from what T-P6-714 made. All of them use it: `heavy.mjs`, `run-generators.mjs`, `gate-together.mjs`, `tests-of-packages.mjs` and those of T-P6-714. While a reader is late, `heavy.mjs` still watches the memory and gives way.
8. A static row finds every script under `scripts/` that passes on the output of a child, or prints without a bound, and ends with `process.exit`. The exceptions stand in a list, each with a reason that a test proves by running it.

## Acceptance criteria
- [ ] The case of 2026-12-30 is shown in the box, with the reason why the slot was held; the row is red without the repair.
- [ ] Rows: the slot of a killed run is free and its scope empty; a live `heavy.mjs`, a number that another process has now, a record without a unit, and a unit with another name end nothing.
- [ ] A row: the waiting run names the holder and the states of its processes.
- [ ] The row of the second case, made to fail at its wait in the closed box, leaves no process.
- [ ] A row with a late reader for `heavy.mjs`: every line of the suite and its own last line arrive. It is red without the repair.
- [ ] The static row, and a run for each exception on its list.
- [ ] A row: `heavy.mjs` with a late reader still ends a command at its memory limit, and gives way.
