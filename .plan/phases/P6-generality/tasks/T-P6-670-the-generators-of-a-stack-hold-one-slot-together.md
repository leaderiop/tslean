---
id: T-P6-670
title: "The generators that a stack asks for hold one slot together, from the first to the last"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2026-12-29T23:11Z
size: S
priority: critical-path
depends_on: [T-P6-662]
human_gate: null
touches:
  - "scripts/run-generators.mjs"
  - "scripts/lib/generators.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/check-slots.mjs"
  - "scripts/heavy.mjs"
  - "scripts/gate-together.mjs"
  - "scripts/check-steps/README.md"
  - "tests/run-generators.test.ts"
  - "tests/heavy-guards.test.ts"
  - "tests/heavy-queue.test.ts"
  - "tests/gate-together-made.test.ts"
  - "vitest.config.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-670 — The generators of a stack hold one slot together

> **Filed and claimed 2026-12-29 under PROTOCOL §16** (O3) by a091-successor-2 on the coordinator's order. A task of its own, so that T-P6-662 is not late.

## Goal
A stack that is prepared for a landing asks the queue once for all its generators.

## Why
In the night of 2026-12-29 to 30 the generators of the big stack waited 1,175 s for a slot, and each of three runs asked again: an hour of waiting for work of minutes (count of the coordinator).

## Instructions
1. One command runs, in the order of `MAKERS`, each generator that the changed files ask for: `node scripts/run-generators.mjs [<base>]`. It takes one slot and holds it from the first to the last. When none is asked for, it takes no slot and says so.
2. The queue takes that command for a generator, as T-P6-662 takes a single one. The single commands stay as they are.
3. `gate-together.mjs` uses the same way for the generators that it runs, if that keeps its check of what each one writes, behind which branch.
4. A generator that prepares a landing does not wait for 25 % of idle processor; the coordinator asks for 10 % at a low weight. T-P6-662 goes further: the first generator does not look at the processor at all. Decide with a measurement whether a bound of 10 % is better, and write a row for the one that stays. What can still hold it: memory, the 40 s after another start, and another generator.
5. The first red generator ends the command with its exit code, and the output names it.

## Acceptance criteria
- [x] Rows: two generators with one slot and one wait; none asked for, no slot; a red one in the middle ends it
- [x] Rows for 4: at the idle share that lets it start, and for a suite of a task at the same share, which waits
- [x] The wait and the run time of the generators of one stack, before and after

## Handoff log

### 2026-12-30T00:05Z · obj-O3 (a091-successor-2) · claimed → review, built on top of the stack T-P6-638, 447, 452, 662
- Did: `node scripts/run-generators.mjs [<base>]` runs the generators that the changes since the base ask for, in the order of `MAKERS`, in one place of the queue; what one wrote can ask for the next. No place when none is asked for. The first red one ends it with its exit code and is named. The queue takes the command for a generator (`isGenerator` in `scripts/lib/generators.mjs`).
- Instruction 3, not done: `gate-together.mjs` commits and compares what each generator wrote, behind each branch, before the next one runs. One place over all of that would also be held during the comparisons and while it stops for a person. It keeps its own places, which go first with `--train`.
- Instruction 4: no bound stays, as T-P6-662 has it. Measured on 2026-12-30 from 00:23 to 00:36, in windows of 20 s: 36 windows, 10 % idle on average, 10 % or more in 16 of them, 25 % or more in 3. A bound of 10 % would have held the generator back in more than half of them, and its weight of 5 already gives way to a landing. The row for both sides is that of T-P6-662 in `tests/heavy-queue.test.ts`, "a generator starts beside a live suite of a task on a busy processor": at 0 % idle a second suite of a task waits and a generator starts.
- Acceptance: on ee635727c 35 test files, those that name the changed scripts and `vitest-projects`: 1,516 tests green.
- The first real run, 2026-12-30 at 00:44, on 00295a3c6 (the stack of T-P6-574 and others, against tsl/join-14), after ae7abec53ee039d37 had run the same generators one by one there: no file moved in either run, and the two verify reports, which hold every line, are the same byte for byte.

| | goldens | corpus | loops | recordings | verify | together | wait |
|---|---|---|---|---|---|---|---|
| one by one, not through the queue | 8 s | 2 s | 2 s | 122 s | 60 s | 194 s | none taken |
| one place | 15 s | 4 s | 5 s | 262 s | 63 s | 349 s | 40 s, once |

  The run times do not compare the two ways: the second run had the weight 5 of the queue on a full machine (load 78, 3 % idle); the first ran outside the queue, and its load was not taken. The wait compares with the evening before: 1,175 s for a place, and each of three runs asked again (count of the coordinator). The 40 s are the pause after another start.
- Not run: hand mutants. The user's yes of 2026-12-29 does not cover this task, and the coordinator let it be so for T-P6-662 too; the reviewer judged the rows by reading. No whole suite.
- A limit that the reviewer named: a change that asks only for the light generators waits for a place too, which the single commands do not. To be changed when a wait shows there.
- After the rebase: `check-plan` and `run-generators` 276 green, static steps green on 82cb249b3. PROTOCOL §9.2 names the command.

### 2026-12-30T01:31Z · obj-O1-rev-262 · review → done (head bd0a9ffaa, tsl/O3-final)
- **Read**: the whole change with its rows, and PROTOCOL §9.2. It is the change that I approved at 3db9c9c8b, moved.
- **No mutant was run, by anybody**: the user's yes does not cover this task. The rows are judged by reading.
- **Limit**: a change that asks only for the light generators waits for a place too.
- **Checks by me on bd0a9ffaa**: `source-readers`, `static-steps`, `guards` green. `source-rows` green on 26b4f5cfe; the only code since then is one line of `tests/test-reuse.test.ts` and, below the stack, the repair of T-P6-668. On 26b4f5cfe `source-readers` was red on `test-tree-purity.test.ts`, by the text of a row of T-P6-638; bd0a9ffaa repairs that row and leaves the tripwire as it is.
- **The move** from 00295a3c6 to ef7421caf: 43 commits, all "=" in the range-diff. The files that both sides changed (`gate.mjs`, `gate-rules.mjs`, `test-reuse.mjs`, `vitest.config.ts`) read together with T-P6-668: nothing meets.
- **Not run by me**: the test files of the stack, which the author ran. Whole suites: in the gate; none of them judges this change.
- Lands together with T-P6-638, T-P6-447, T-P6-452, T-P6-662 and T-P6-670, since each ends the kept results.
