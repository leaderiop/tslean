---
id: T-P6-832
title: "A round in two stages: the dear tests begin when the cheap ones are green"
phase: P6
lane: process
status: review
owner: obj-O3
claimed_at: 2027-01-01T14:56Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/gate.mjs"
  - "scripts/gate-together.mjs"
  - "scripts/heavy.mjs"
  - "scripts/test-record.mjs"
  - "scripts/lib/first-stage.mjs"
  - "scripts/lib/gate-places.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/gate-words.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "tests/gate.test.ts"
  - "tests/gate-stages.test.ts"
  - "tests/gate-table.test.ts"
  - "tests/gate-together.test.ts"
  - "tests/test-reuse-commands.test.ts"
  - "tests/support/gate-world.ts"
  - "tests/heavy-guards.test.ts"
  - "tests/heavy-queue.test.ts"
  - ".plan/PROTOCOL.md"
  - "scripts/lib/declared-inputs.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-832 — A round in two stages: the dear tests begin when the cheap ones are green

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by a091-successor-2, on the order of the coordinator.

## Goal

A round that is red for a cheap reason costs its cheap checks, and not the dear test files too. No test is dropped, and none that stage 1 ran green runs again in stage 2.

## Why

In the 24 hours to 2027-01-01 15:10 the landing places used 1,317,600 s of tests for 37 landings with 77 tasks. 527,900 s of it were red rounds. The test files that the first stage takes were 24 % of the seconds of those rounds, and nearly each of them had a red there. About 151,000 s a day would not have run twice for one landing, about 2,000 s per landed task.

## Plan

1. Stage 1: all checks under 100 s, those that the table names with a reason, and of the suites of front, translate, cli and drt the files that took 40 s or less the last time, or have no time. A red one lets the others of stage 1 run to their end, then the round is over.
2. Stage 2: the dear checks and test files.
3. The clock: a green round does not become longer by more than five minutes. When all of stage 1 has begun and a quarter of the processor has nothing to do, stage 2 begins ahead.
4. Stage 2 is refused for a task that the other place judges already.
5. PROTOCOL §9.2: the order of a round, by the coordinator: a task belongs to one place from its first round; everything accepted joins before stage 2; then the round is closed; a green head is not joined with others and judged again, and after a rebase only that runs again whose files changed.

## Acceptance

- [x] Rows for: a red of stage 1, stage 2 begun ahead and ended, nothing run twice, totals of the whole suite, the refusal of a task at two places
- [x] PROTOCOL §9.2
- [ ] Clock and seconds of the next three rounds, beside the old order

## Handoff log

### 2027-01-01T15:43Z · a091-successor-2 (obj-O3) · claimed → review (code e7f955757, branch `tsl/T-P6-832`)
- **The gate:** `Stages` in `scripts/gate.mjs`. The first stage holds every check under 100 s and the long ones of `FIRST_STAGE` in `gate-rules.mjs`; a red one lets it run to its end. The suites of front, translate, cli and drt have two rows each, `<name>-first` and `<name>-suite`. A gate refuses to end green when a check has no result.
- **The suites:** `test-record.mjs run --stage first|second`, which `heavy.mjs` passes on. What the first stage ran green holds for the same tree, packages, tools, machine and environment, in this worktree only (`scripts/lib/first-stage.mjs`). Without records, or with `--fresh`, the second stage runs every file.
- **Ahead of its time:** the second stage begins when all of the first has begun and a quarter of the processor had nothing to do for 20 s. A red check of the first stage ends it then.
- **Two places:** the later one is refused the second stage for a task that the earlier one judges (`scripts/lib/gate-places.mjs`). A worktree of an author is no place.
- **Changed on purpose:** a red quick check no longer ends the cheap checks beside it (coordinator). To be counted: how often that costs more than five minutes.
- **Review by a4acaf9379d5cf3d7:** two false greens and one wrong answer in the search for the branch at fault, found by trials and repaired in e7f955757; yes for that head, on condition that the tests of the author end green.
- **Measured later:** clock and seconds of the next three rounds, beside a calculation of the old order.
- Not run: whole suites, `pnpm check`.
- **A commit of T-P6-816 lands under this task (2027-01-01T16:52Z, landing place 2):** a49ba44da moves the row of two generators from `tests/heavy-queue.test.ts` to `tests/heavy-guards.test.ts`; the row was red in the gate of landing place 1, and by decision of the coordinator T-P6-816 merges without its repair, which comes with this round. Written by a472f874521f06b62, yes of ab8aa09ce4c03d8c2 for that commit.
