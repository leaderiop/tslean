---
id: T-P6-723
title: "A run of the queue that was killed outright holds no slot, and no script loses the end of its output"
phase: P6
lane: process
status: done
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
- [x] Rows: the slot of a killed run is free and its scope empty; a live `heavy.mjs`, a number that another process has now, a record without a unit, and a unit with another name end nothing.
- [x] A row: the waiting run names the holder and the states of its processes.
- [x] The row of the second case, made to fail at its wait in the closed box, leaves no process.
- [ ] A row with a late reader for `heavy.mjs`: every line of the suite and its own last line arrive. It is red without the repair.
- [x] The static row, and a run for each exception on its list.
- [x] A row: `heavy.mjs` with a late reader still ends a command at its memory limit, and gives way.

## Handoff log

### 2026-12-31T01:22Z · obj-O7-rev-421 · in-progress → review
- **Why the slot was held (in the box, on the base 08b3cb064):** killed alone, `heavy.mjs` has a watchdog that frees the slot after 10 s, also with stopped processes; only a child with a process group of its own lives on. With the watchdog killed too, the slot stays held while one process of the command's group lives, stopped or running. So on 2026-12-30 the watchdog must have been gone as well. That step is a conclusion, nobody recorded it.
- **Repair of the slot:** the record of a slot names the scope of its command (`unit`). The watchdog ends that scope, and so does a run that waits, 20 s after the death, but only by `scopeLeftBy`: this host, the exact form of our own name with the number of that `heavy.mjs` in it, and no process with that number now except the killed one itself. In doubt nothing is ended. After a minute a waiting run names each holder, the states of its processes and how the slot gets free.
- **Limits:** where no scope is known (no systemd, as in the box) a slot whose run and watchdog are both killed stays held, on the head too; it is named, with the processes to look at. If nobody waits, nobody looks: what a killed run left stays until then.
- **Lost output (box, reader 6 s late):** on the base 1,843 of 5,000 lines of a green suite arrive, with exit code 0, and 1,660 of a red one. On 699665564 all 5,000 in both, as with a reader in time and with a run of the kind `full`.
- **The second case (box):** the wait of the row in `mutation-runner-calibration.test.ts` made to run out while the worker lives. With the old row the worker and its child outlive their test process by 5 s, until the clean-up of the whole suite (`leftovers-global.mjs`) ends them; with the new row both are gone together with it. The 26 hours of the first report are not explained by this: that clean-up did not reach the process then.
- **One way to end:** each script that calls `process.exit` imports `handed-over.mjs`, five under `spec/scripts` and the two TypeScript ones too. Those that may not wait for each line (`heavy.mjs`, `test-record.mjs`) use `lib/end-of-output.mjs`. The static row counts the calls of the seven exceptions, and each has a row that runs it.
- **Found in the review:** a run that gave way and may not start again held its slot while it waited for its reader. It frees it first now; the row is red on the `heavy.mjs` of 0f706c2ee in the box. The same repair where a green record is found has no row.
- **Found by the checks, repaired:** step 51 and the gate table did not know the new import of the Lean audit; three scripts took their limit of memory second; two commands of the new test had no limit; three tests copy a script into a folder of its own and did not take `handed-over.mjs` along (173ffbd7f). So did a fourth, `made-record.test.ts`, which came with T-P6-718; the author of T-P6-737 found it on the join. `affected-tests.mjs` names the first three, and I ran it only after `plan-state` had been red.
- **Criterion 1, left open in one half:** the case is shown in the box, by a script and not by a row of the tests: on the base, with run and watchdog killed, the next run still waits after 25 s. The row with a real scope ("and its watchdog too, its processes are stopped …") has never run on the old `heavy.mjs`, as the box has no systemd, and it is not to run with a real scope outside the box.
- **Criterion 5, left open in the same half:** the loss on the base is shown in the box by a script. The rows with a late reader are green on the head and have not run on the old `heavy.mjs`.
- **`plan-state` on 173ffbd7f:** its 346 tests are green. `--touches-diff` names six files, all of T-P6-746 and T-P6-750, which this branch stands on and main does not have yet: their two task files, `scripts/check-gate-readers.mjs`, `scripts/gate.mjs`, `tests/gate-table.test.ts`, `tests/support/gate-world.ts`.
- **Runs on 699665564, green:** 12 test files alone (heavy-queue, check-slots, memory-scope, temporary-room, gate-table, step-record, heavy-killed, handed-over, mutation-runner-calibration, blocking-calls-guard, script-limits, declared-inputs), check-gate-readers (1,235 of 1,235 test files have a record that counts), guards, source-rows, documents, test-lists, static-steps, source-readers. **On 173ffbd7f, green:** lean-canary, ts-canary, worker-result; static-steps, source-readers; and of its 104 affected files the first seven: test-reuse-during, test-reuse-answers, test-reuse-changes, test-reuse-modules, shadow-extractions, load-flakes, noted-extractions-traced.
- **On the join c73686d3c** (on T-P6-720 ba6be5da1 and T-P6-718 b7a480775): by the reviewer made-record, declared-inputs and handed-over (71 tests) and the static steps, green; by me nothing has ended yet.
- **Not ended at this handoff, run by place 2 on the join or by its gate:** test-record and source-readers on this head.
- **Not run by me:** the other 97 affected files. I ended that run on the coordinator's order, without a red. The named files run once on the join of the round (place 2), the others in its gate.

### 2026-12-31T01:22Z · obj-O1-rev-430 · review → done (head 87be322cb)
  - **Did:** read the eleven commits: how a slot names the scope of its command, when the watchdog or a waiting run may end that scope, what a waiting run says, the one way to end a script after its output, the static row with its exceptions, and the rows. Approved.
  - **Acceptance:** criteria 2, 3, 4, 6 and 7 are met. Criteria 1 and 5 stay unticked in one half each: the case and the loss are shown on the base in the closed box by a script, but the rows themselves have not run on the old `heavy.mjs`. The box has no systemd, and nobody runs the old `heavy.mjs` with a real scope outside it; the coordinator has agreed to that for criterion 1. Whole suites: in the gate. The test files that count or list what the round changes run once on its join, at landing place 2.
  - **Tree:** code c73686d3c on T-P6-720; its commits are equal by range-diff to those I read. 87be322cb changes the task file only.
  - **Probes:** none in code that ends processes, as the task asks.
  - **Commands:** on 699665564: heavy-killed, handed-over, heavy-queue, heavy-guards, check-slots, script-limits, blocking-calls-guard and memory-scope, 322 tests. On 173ffbd7f: lean-canary, ts-canary and worker-result, 72 tests. On c73686d3c: made-record, declared-inputs and handed-over, 71 tests. All exit 0. Static steps on all three: the partial run passed.
  - **By the author, not repeated by me:** all runs in the closed box, `check-gate-readers` and the gate parts on 699665564, source-readers on 173ffbd7f, the first seven of the affected files.
  - **Not run by me:** test-record and source-readers on c73686d3c, which had not ended at the author either: test-record runs on the join, source-readers in the gate. The other 97 affected files; the whole suites; `pnpm check`.
  - **Limits:** without a known scope, a slot whose run and watchdog are both killed stays held, and is named. If nobody waits, what a killed run left stays until somebody does.
  - **Recordings, regenerated artifacts, flakes, baseline-only:** none.
  - **Valid for:** 87be322cb, and each rebase of it whose range-diff shows only equal commits.
