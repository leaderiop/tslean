---
id: T-P6-706
title: "Every run of ours has a limit on its memory, and says so when it reaches it"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-30T14:37Z
size: M
priority: critical-path
depends_on: ["T-P6-703"]
human_gate: null
touches:
  - ".plan/PROTOCOL.md"
  - "scripts/check-steps/README.md"
  - "scripts/compare-outputs.mjs"
  - "scripts/drt-mutation.mjs"
  - "scripts/gen-corpus-lean.mjs"
  - "scripts/gen-loop-examples.mjs"
  - "scripts/gen-tsir-goldens.mjs"
  - "scripts/gen-unsupported-features.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/memory-limit.mjs"
  - "scripts/lib/memory-scope.mjs"
  - "scripts/lib/stand-back.mjs"
  - "scripts/low.mjs"
  - "scripts/random-unions.mjs"
  - "scripts/record-tsir.mjs"
  - "scripts/throw-free.mjs"
  - "tests/memory-scope.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-706 — Every run of ours has a limit on its memory

> **Filed 2026-12-30T14:37Z under PROTOCOL §16** (O7, O5) on the coordinator's order.

## Goal
A run that grows without end dies alone, whoever started it, and says why in one line.

## Why
On 2026-12-30 from 15:28:35 to 15:31:58 local time one Node process took 67.9 GiB of memory and 17.2 GiB of swap, beside a landing and the full check of main, until the kernel ended it for the whole machine (`constraint=CONSTRAINT_NONE`, `global_oom`). It did not come past a limit: it had none. It was an exploring script, started with the line that scripts/check-steps/README.md gives for work by hand, `systemd-run --user --scope … -p CPUWeight=…`, which sets a weight and nothing else.

What has no limit today:
- that line, and whatever is started with it;
- every plain `vitest run` outside the queue: `stepAside` (T-P6-447) moves it into a scope with a weight alone, and leaves it where it is when it has a weight already;
- the scripts that run our packages or Lean and are started by hand.

`heavy.mjs` (16 and 40 GiB) and `run-check.mjs` have one. From 2026-12-29 00:00 to 2026-12-30 16:00 the journal has about 6,600 scopes that somebody started by hand. Four took more than 16 GiB (18, 21, 52 and 67), about 85 took 8 or more.

## Scope
1. `node scripts/low.mjs [--memory <GiB>] -- <command>` for work by hand: low weight, 16 GiB, no swap. It replaces the bare `systemd-run` line in README and PROTOCOL §14.
2. A plain `vitest run` gets a limit too, also one in a scope that has only a weight (it keeps that weight), and also below a gate (with the normal weight there). The limit comes from the memory that the records of its test files give, between 8 and 16 GiB; 16 when a file has no record.
3. The scripts that run our packages by hand put themselves into such a scope, one line each. A row finds a new script without it. Not those that are steps of the check (`tsl-census*`, `lean-scenarios`): there and in the queue they have a limit, and the inputs of a step are declared, so the line would repeat minutes of census after each change of `memory-scope.mjs`.
4. Swap counts: none is allowed, as in the queue.
5. Whoever reaches the limit says so in one line with the limit and the peak, also when the kernel ended the main process itself, and the exit code is not 0.

Not in scope: `gate.mjs` and `gate-together.mjs` themselves. They start only runs that have a limit of their own after this.

## Acceptance criteria
- [ ] A row for each of 1, 2, 3 and 5 with a real scope and a process that grows past a small limit.
- [ ] A run in a scope that has a limit already stays where it is.
- [ ] Without systemd, and on CI, everything runs as before.

## Notes
On top of T-P6-703, which changes the same function (`mayStepAside`). T-P6-703 does not wait for this.

## Handoff log
### 2026-12-30T14:37Z · obj-O7-rev-421 · filed and claimed
- **Cause:** read in the kernel log and the journal of the user, and confirmed by the owner of the run, who sent the command.
- **Next:** build on `tsl/T-P6-703`.

### 2026-12-30T15:04Z · obj-O7-rev-421 · claimed → review
- **Did:** `limitHere` in `scripts/lib/memory-scope.mjs` takes the place of `stepAside`: it moves a process into a scope with a limit and no swap, unless it has a limit. The global setup of vitest and `scripts/lib/memory-limit.mjs` (one line in 9 scripts) call it. `scripts/low.mjs` starts anything else.
- **Says so:** a small shell in the scope waits for the end of the process and reads what the kernel counted, so the line comes also when the kernel ended the process itself.
- **Checks:** `tests/memory-scope.test.ts`, 77 rows with real scopes, among them one for each way to reach a limit. 42 neighbouring test files below a gate process, 1,563 rows: 18 were red, for the census scripts and the list of source rows; repaired, and the 6 files concerned run again, 387 rows green. A real run of one test file got 8 GiB, no swap, and kept its weight of 20.
- **Records:** the record of a test file measured by hand names the same paths as on T-P6-703, and the two new scripts, which that test reads.
- **Deliberate mistakes: not run, refused by the check** (the automatic check of the session, since they take the limits out of the code). The coordinator has asked the owner, and nobody runs them in any form before a yes. The reviewer reads the rows for each of the eleven points instead.
- **Changes for others:** a run in a scope with a weight alone now leaves it for one with a limit. A plain `vitest run` below a gate has a limit too, of 8 to 16 GiB: read in the first landing whether one reaches it.

### 2026-12-30T15:34Z · obj-O1-rev-262 · review → done
- **Did:** read the whole change, approved: `limitHere` with `mayMove` and `TELLS`, `limitOf` and `limitFor`, `low.mjs`, the import in nine scripts, the documents.
- **No hand mutants, in any form,** by the author or by me: the automatic check refused the author's run, and the owner has been asked. That the rows catch the mistakes is therefore READ, not shown.
- **The eleven points, read against the rows of `tests/memory-scope.test.ts`:** each has at least one row that I expect to be red, and the author's list holds, with one addition. 1, a scope with a weight alone stays: also 730, 737 and 742, which start in such a scope. 2: 492, 527, 595. 3, swap: 595, 742. 4, no limit: 595, 730, 737, 742. 5: 492, 527, 595. 6: 730, 737. 7: 730. 8: 751. 9: 746. 10: 721. 11: 782.
- **`limitOf` has no row.** I called the unchanged setup with a stand-in for vitest and the real records, for each of 1,173 test files alone: no difference from my own sum of the same records. 1,158 get 8 GiB, 7 have no number and get 16, the largest known one (`verdict`) 13.5. A row of that kind is worth having.
- **`TELLS`:** by reading, it ends with the process, since only that holds its input. It has not the mark by which the runs look for what a test left, so it is not taken for one. `hand-mutants.mjs` ends it with the group and can lose the line; the mutant is ERROR then, not killed.
- **A record cannot be green over a death:** a file that is measured alone does not use the global setup, stays in the group of its caller, and that one asks the kernel.
- **Run by me on d3e71d212:** `memory-scope` and `source-rows-guard` 131 of 131; `static-steps`, `guards`, `source-readers`, `source-rows` 0; 33 neighbouring files, 1,545 of 1,546. The red row, `test-record.test.ts`, "a change skips the test files that do not read it", met its limit of 30 s; alone it was green in 23.7 s.
- **Open, not a condition here:** `node scripts/test-record.mjs run|measure|prove` by hand has no limit for the files that it runs alone (`runAlone`, `config: false`), and the README does not name it among what has none. Until that is repaired: through `low.mjs` or the queue.
- **To read in the first landing:** whether a plain vitest below a gate reaches its limit.
- **Not run:** `pnpm check`. Whole suites: in the gate.
- **Lands with T-P6-703 or after it.** Valid for d3e71d212, and a move of it whose range-diff shows only "=".

### 2026-12-30T16:44Z · obj-O1-rev-262 · done, two rows reviewed
- **Did:** read 6e58ff9ea, approved: 13 lines in `tests/memory-scope.test.ts`, no other file. No deliberate mistakes, by the author or by me: the file is about ending processes.
- **"a busy processor lets a landing start":** it takes either sentence of the queue. Were the run let in too early, the count of the slots or its exit code would still make the row red.
- **"nothing is left of those one after the other":** the processes of all looks are counted together, for at most 27 s. An end that comes too late, after 30 s, makes the row red and not green: the two processes beside the run are gone then, and it asks for them.
- **The two rows that count to 220:** nearly all that they count live 30 s. A process that a shell has just made shows the words of the shell for a moment, so a short `sleep 0.002` can be among them. It comes from the second starter, whose work the number is to show, so the row loses nothing that matters.
- **Run by me on 6e58ff9ea:** the whole file, 77 of 77; `static-steps` 0. Whole suites: in the gate.
