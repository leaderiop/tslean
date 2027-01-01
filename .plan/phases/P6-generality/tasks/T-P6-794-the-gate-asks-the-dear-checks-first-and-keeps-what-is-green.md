---
id: T-P6-794
title: "The gate takes throw-free and the long generators from the preparation, and an early red of the readers ends nothing"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2026-12-31T20:39Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/gate.mjs"
  - "scripts/gate-together.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/run-generators.mjs"
  - "scripts/lib/step-record.mjs"
  - "tests/support/gate-world.ts"
  - "tests/gate-stages.test.ts"
  - "tests/gate-together-made.test.ts"
  - "tests/gate-readers.test.ts"
  - "tests/gate-table.test.ts"
  - "tests/run-generators.test.ts"
  - "scripts/lib/memory-scope.mjs"
  - "tests/memory-scope.test.ts"
  - "tests/gate.test.ts"
  - "tests/gate-together.test.ts"
  - "tests/handed-over.test.ts"
  - "tests/made-record.test.ts"
  - "scripts/heavy.mjs"
  - "scripts/lib/check-slots.mjs"
  - "scripts/lib/reviewed-tree.mjs"
  - "tests/heavy-guards.test.ts"
  - "tests/heavy-queue.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-794 — The gate takes throw-free and the long generators from the preparation, and an early red of the readers ends nothing

> **Filed 2026-12-31 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order after the count of the red rounds.

## Goal

A round that will be red says so early, or before it starts, and a round that is red for a missing row of a table keeps what is green.

## Why

Counted for 2026-12-31, 00:00 to 20:30: 28 of 106 rounds were red and cost 273,000 s of processor time. `throw-free` was red in three of them (45,000 s) and is among the last checks to end. `gate-readers` was a reason in four rounds (33,000 s), and an early red of it ends all other checks. Generated files that nobody had made again were the only reason of four rounds since 29 December, and one of the reasons of three more.

## Plan

1. Who prepares a round runs `throw-free` on the joined tree with the long generators. The gate takes that green result when nothing that the check reads changed since. Without one it starts `throw-free` first, and the other long checks wait for it.
2. An early red of `gate-readers` stays red to the end, but the other checks go on and keep their results. After the row is added the script chooses what reads the table and runs that again.
3. `gate-together.mjs` refuses to start when the changed paths ask for a long generator and there is no result for this joined tree. The message names the command, and there is no switch to go round it.
4. In the queue the preparation of a round goes before the runs of authors, after what a running gate waits for, and ends no run that has started (order of the coordinator, the same evening).

A place ends a round by hand once it knows that the repair touches a source of a package: PROTOCOL §9.2 says so, by a commit on main.

## Acceptance

- [x] A test shows that the gate takes the prepared result of `throw-free` for the same tree, and not for one in which something that the check reads is different
- [x] A test shows that without such a result `throw-free` starts first and the other long checks wait for it
- [x] A test shows that after an early red of `gate-readers` the other checks run to their end, that the gate is red, and that the next one runs only what reads the table
- [x] A test shows that `gate-together.mjs` refuses without the result of a long generator that the paths ask for, and names the command
- [x] A test shows the order of the queue: a landing, the preparation of a round, the run of an author

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T23:16Z · a091-successor-2 · claimed → review
- Did:
  1. `scripts/gate.mjs --prepare` runs the checks marked `leads` in `scripts/lib/gate-rules.mjs` (now only `throw-free`) and keeps a green result under `.git/tsl-gate-prepared/`. `run-generators.mjs --long` starts it when nothing is left to commit. The gate takes the result when the commands and the installed packages are the same and nothing that the check reads changed.
  2. Without a result the gate starts the `leads` check first. Checks of 100 s or more wait for it, short ones run beside it, and those that wait do not begin when it is red.
  3. An early red of `gate-readers` ends no other check. They run to their end and keep their results, and the gate and its record stay red.
  4. `gate-together.mjs` asks `run-generators.mjs --long --known` before the first gate of a command. When a long generator that the paths ask for has no result, it stops and names the command.
  5. In the queue the preparation of a round goes before the runs of authors and after a landing that could start now, and it ends no run. This is for a tree whose changed tasks are all `done` (`scripts/lib/reviewed-tree.mjs`).
  6. (after the reading of ab8aa09ce4c03d8c2) Short and long suites stand in one set of queues. Before, a long one that was let go could start beside a short one that builds with Lake too.
  7. A gate that is ended goes only when its checks have ended, and so does the joint gate over it. Before, both left at once while checks still read the worktree, and a second gate could begin there. `tests/gate-together.test.ts` was red once in a gate for this reason.
  8. `tests/made-record.test.ts`: its small repository has the module that `run-generators.mjs` asks now.
- For the reviewer:
  1. A prepared result counts when nothing that the check reads changed, not only for the identical tree. A commit of the plan therefore does not lose it.
  2. A change of `gate-rules.mjs` makes every check that reads the code of the gate start again. After a missing row is added that is cheap through the records of each file, except for `throw-free`.
  3. When the preparation moves generated files in another worktree, the joint worktree does not take them. It takes only what it moved itself.
  4. When main moved, or a branch went out of the round, the same command does not ask for the preparation again.
  5. The queue rule is about order only. A generator of an author that is running already is waited for, because one generator runs at a time.
- Once, at the landing: `scripts/lib/step-record.mjs` changed, and its text is in the key of every check-step. All of these records are lost once, about 1,700 s for the four long steps.
- Rows: `tests/gate-stages.test.ts`, `tests/gate-together-made.test.ts`, `tests/run-generators.test.ts`, `tests/gate-table.test.ts`, `tests/memory-scope.test.ts`, `tests/heavy-guards.test.ts`, `tests/heavy-queue.test.ts`; find them with `-t T-P6-794`.
- Base: main with T-P6-791.
- Runs: on 7f98a642b, in a worktree that is a subvolume (T-P6-797): all quick checks exit 0; the 41 test files that name a changed file 2,230 passed; `check-gate-readers.mjs --any` exit 0; the row for an ended gate 6 times green alone. Two rows were red before that and are repaired: `tests/handed-over.test.ts` (the third `process.exit` of gate-together.mjs, which belongs to a signal, is on its list) and `tests/gate.test.ts` (an ended gate waited for the stress part that it had let go, and Node left with 13).
- Next: review. PROTOCOL §9.2 describes this on main already (f754ed6cb).

### 2027-01-01T00:10Z · a091-successor-2 · review → review (two points of ab8aa09ce4c03d8c2)
- Did: a row that asks what ran while checks still run uses `soFar` of `tests/support/gate-world.ts`, which takes no line away; with `ran` a line could be lost, and the row waited its minute. A row in `tests/heavy-queue.test.ts`: a tree that changes no task is no prepared round.
- Runs on d4e58a53f: the two rows 12 times in a row green; the new row is red without `tasks.length > 0`; the 13 test files that use the helper or hold the lists 477 passed; the typecheck of the tests and the lint of the plan green.

### 2027-01-01T00:12Z · obj-O7-rev-421 · review → done (head 291351ad2, code d4e58a53f)
- Read: the whole change, and the repair of the rows. All five acceptance points hold.
- Runs: on 1d3da5732 the eleven named test files 486/486. On d4e58a53f `gate-stages` and `heavy-queue` 78/78, and the two rows that were red in 3 of 9 runs before the repair: 10 runs of 10 green.
- Mutants by hand: 22, of which 21 are killed: 19 by the named files, "`--prepare` is a landing" by the whole `memory-scope.test.ts`, and "an unchanged tree is a round" by the new row. The one left, "a prepared result of another command counts", changes no answer today: there is one command.
- Found and repaired during the review: two checks that compile Lean could run side by side while `throw-free` led; and the two rows above lost a line now and then.
