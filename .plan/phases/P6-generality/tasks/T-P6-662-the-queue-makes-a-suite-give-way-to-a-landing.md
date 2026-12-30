---
id: T-P6-662
title: "A suite that no gate started gives its place to a landing that is held back, and goes on afterwards; one of them at a time while a gate runs"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2026-12-29T21:22Z
size: M
priority: critical-path
depends_on: [T-P6-447, T-P6-452]
human_gate: null
touches:
  - "scripts/heavy.mjs"
  - "scripts/lib/check-slots.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/generators.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/check-steps/README.md"
  - "tests/test-reuse.test.ts"
  - "tests/heavy-queue.test.ts"
  - "tests/heavy-guards.test.ts"
  - "tests/check-slots.test.ts"
  - "tests/memory-scope.test.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-662 — The queue makes a suite give way to a landing

> **Filed and claimed 2026-12-29 under PROTOCOL §16** (O3) by a091-successor-2 on the coordinator's order. Built directly after the hand mutants of T-P6-447 and T-P6-452. Apart from T-P6-656, which changes when a run of a landing starts and not who has to end.

## Goal
A run of a landing never waits longer than about a minute for a place that a suite of a task holds. Nobody needs a wrapper for that.

## Why
By PROTOCOL §9.2 each author now runs whole suites before `done`. On 2026-12-29 at 22:18 such suites of two tasks held places while place 1's gate had the suites of tsir, smt and front waiting. T-P6-447 gives a place beside a run of low weight to a landing, but that run goes on and uses the processor and the memory. Until this task lands, `~/.local/state/tslean-sentinel/suite.mjs` does it, when an author uses it.

## Instructions
1. A suite run of `heavy.mjs` without `--train`, and not below a gate, ends its command when a run of a landing has waited longer than 60 s (`landingWaits`). It gives its place back, takes a new ticket, and starts the command again when it is next.
2. What it had finished stays: the records of the test files that were green are written before its command ends.
3. While a gate runs, at most one such run is live; the others wait and say why. **Limit:** "a gate runs" means that one of its runs is live or waits in the queue. Between two of them a second suite can start (accepted by a16a6959638695214, 2026-12-30). A `heavy.mjs` from before this task does not know the rule.
4. A run that was made to give way has no result: its exit code comes from the run that went to its end. A run that never gets to its end says how often it gave way.
5. PROTOCOL §9.2 names the queue in place of the wrapper, and the wrapper goes.
6. A suite that has been in the queue for 30 minutes, counted from its first ticket, is not ended any more (yes of the coordinator, 2026-12-29). Reason: by T-P6-447 such a run starts beside landings that follow one another for hours; without this rule it would be ended again and again and never finish. Price: a landing can run beside one suite of weight 5, which holds no place of it.
7. A generator of a landing place (`scripts/lib/generators.mjs`), which runs without `--train`, is not ended. It waits for no suite of a task and no landing, only for the generator before it, and a suite of a task gives way to it as to a run of a landing and does not start again while it waits (coordinator, 2026-12-29): a landing depends on it, and nothing of a generator that is ended stays.

## Acceptance criteria
- [x] A row for each side of 1: longer than 60 s and not; a landing and another run; a suite of a task, one with `--train`, one below a gate, a full check
- [x] A file that was green before the run gave way is not run again
- [x] While a gate runs a second suite of a task waits; without a gate both run
- [x] A signal from outside still ends the run for good
- [x] A row for each side of the 30 minutes
- [x] Rows for 7: a generator beside a suite of a task and beside a landing, a second generator, a suite that gives way to a generator

## Handoff log

### 2026-12-30T01:17Z · obj-O3 (a091-successor-2) · claimed → review
- Did: rules 1 to 4, 6 and 7. `scripts/heavy.mjs` ends the command of a suite of a task for a landing or a generator that waits, and starts it again; `scripts/lib/check-slots.mjs` decides it; `scripts/lib/generators.mjs` names the generators; an interrupted run of `test-reuse.mjs` writes its green records at once. Rule 5: PROTOCOL §9.2 names the queue; the wrapper is outside the repository and goes after the landing.
- **No hand mutant was run:** the user's yes of 2026-12-29 does not cover this task. The reviewer judged the rows by reading. Four rules, and the rows that watch them, in `tests/heavy-queue.test.ts` and `tests/heavy-guards.test.ts`: the 60 s ("its command ends, it waits, and then it starts again"), the 30 minutes ("after 30 minutes in the queue it is not ended any more"), a suite that waits while a generator waits ("a suite of a task gives way to a generator that waits"), the exit code after both signals ("told to end for a landing and then from outside, it does not end green").
- Stands on `tsl/O3-stack-next` (on 00295a3c6, the stack of T-P6-574 and others) with T-P6-638, T-P6-447, T-P6-452 and T-P6-662, which land together, since each ends the kept results. a16a6959638695214 read the whole range-diff.
- Acceptance, on 0292f8372 (the rebased stack): the 65 test files that the stack changes or that name its scripts, 3,076 rows, all green. After it only PROTOCOL §9.2, `test-record.test.ts` and this entry changed: `check-plan` 270 green, and `test-record`, `test-reuse` and `blocking-calls-guard` whole on 49e865276, 364 green. Static steps green on 4880a81ec, and again on the last head before this entry. An earlier run, on 76012401c, had 6 red of 3,061: three rows expected the older text of a red run, one command had no limit (all four repaired), and two rows of `noted-extractions.test.ts` were red on main until T-P6-667 ("asked again give the same answer…" and "hold a program that a test wrote…"). 81dee484e was committed while the last files of that run still ran; the run on the rebased head has none of this.
- Whole suites: none judges this change; it is tools, tests and text.
- Not run: `pnpm check`, a gate.
- Next: T-P6-670, the generators of a stack hold one slot together.

### 2026-12-30T01:31Z · obj-O1-rev-262 · review → done (head bd0a9ffaa, tsl/O3-final)
- **Read**: the whole change with its rows, and PROTOCOL §9.2.
- **No mutant was run, by anybody**: the user's yes does not cover this task. I judged by reading that the rows named above would be red without their rules.
- **After the landing**: rule 5 has a part outside the repository, the wrapper.
- **Checks by me on bd0a9ffaa**: `source-readers`, `static-steps`, `guards` green. `source-rows` green on 26b4f5cfe; the only code since then is one line of `tests/test-reuse.test.ts` and, below the stack, the repair of T-P6-668. On 26b4f5cfe `source-readers` was red on `test-tree-purity.test.ts`, by the text of a row of T-P6-638; bd0a9ffaa repairs that row and leaves the tripwire as it is.
- **The move** from 00295a3c6 to ef7421caf: 43 commits, all "=" in the range-diff. The files that both sides changed (`gate.mjs`, `gate-rules.mjs`, `test-reuse.mjs`, `vitest.config.ts`) read together with T-P6-668: nothing meets.
- **Not run by me**: the test files of the stack, which the author ran. Whole suites: in the gate; none of them judges this change.
- Lands together with T-P6-638, T-P6-447, T-P6-452, T-P6-662 and T-P6-670, since each ends the kept results.
