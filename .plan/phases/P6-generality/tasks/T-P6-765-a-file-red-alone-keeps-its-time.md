---
id: T-P6-765
title: "In a suite the changed test files go first, then the longest, also one that was red alone"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2026-12-31T04:43Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "tests/gate-table.test.ts"
  - "tests/gates-on-the-repository.test.ts"
  - "tests/test-reuse.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-765 — In a suite the changed test files go first, then the longest, also one that was red alone

> **Filed 2026-12-31 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order.

## Goal
The files that run alone go longest first, also one whose last run alone was red. In a gate, the files that changed themselves go before them, so that a fault of the change is seen after a minute or two.

## Why
A file that was red alone and then green in vitest is recorded with 0 ms (`settle` in `scripts/lib/test-reuse.mjs`), so it goes last the next time. `analyze-lean-replay` ran by itself at the end of `cli-suite` in both gates of 2026-12-31, 05:13 CET, for 199 and 195 s. Computed from the logs, the longest first gives 1,878 s for 2,069, 881 s for 1,045, and nothing in the third gate looked at (04:35), where no such file ran last.

## The changed files first (coordinator, 2026-12-31)
Two recordings that no row asked for any more were found only by `assumption-texts.test.ts`, after 3 minutes of a gate (T-P6-762). So the files whose own text or list of recordings changed go first: at most as many as there are places, the longest of them; the other changed files follow by length with the rest.

Replayed with the logs of three gates, 300 random draws for each number of changed files, 8 places, 16 GiB. The change of the computed time of the suite, mean:

| gate (end, CET) | longest first | 1 changed | 3 | 8 | 20 |
|---|---|---|---|---|---|
| place 1, 04:35 | 1,819 s | -3.3 % | -3.4 % | -3.5 % | -3.5 % |
| place 1, 05:13 | 1,878 s | +3.3 % | +4.6 % | +3.7 % | +3.6 % |
| place 2, 05:13 | 882 s | -0.8 % | +3.4 % | +6.6 % | +6.2 % |

The worst single draw was +23 %. Up to 8 changed files end on average after 64 to 110 s, without this after 654 to 1,392 s. The coordinator accepts a suite that is a few percent longer for that. One place for the changed files, one after the other, costs less and gives away most of the gain: 8 of them end after 307 to 1,053 s.

## Looked at and not done: 24 GiB for the cli suite
From the logs of the same three gates, no new runs: memory holds the number of files at once down for 78 to 91 % of the computed time, the eight places for 4 to 8 %. With a limit of 24 GiB for 16 the computed time falls by 27 to 34 %. The coordinator's rule for a larger share: at least 16 GiB left after the 24 and all reservations, and under 2 % of the last minute lost to waits for memory. By the lines of the 15 starts of this suite in a landing that are kept (2026-12-30 23:34 to 12-31 05:42), at most 4 would have got it: 15 had 40 GiB available, 4 were under 2 %. What was reserved is not in those lines, so 4 is an upper bound. The coordinator asked for half, so the limit stays at 16 GiB.

The peaks hold no page cache: `memoryOfTree` adds `RssAnon`, `RssShmem` and `VmSwap`. The 6.8 GiB of `verdict` are memory of its processes (its last twelve peaks: 6,727 to 6,941 MiB).

## A command that was cut off
In a gate of 2026-12-31 a row of `tests/gates-on-the-repository.test.ts` failed with a JSON error: a command was ended at its limit of 60 s and its half output was read as an answer. The same command takes 2 to 4 s at load 94; what it waited for at load 99 to 135 is not known. The rows of this file now wait up to 100 s for a command, and one that is ended says so.

## The suites that a gate leaves out (coordinator, 2026-12-31; found by obj-O1-rev-262)
`smt-suite` did not run for a change of `packages/tsir`, on which `packages/smt` is built. Compared: the packages that each `package.json` names, and the `when` of each suite. The price is a replay of the 282 landings of the last seven days: the test files whose record read a changed source, with the median of their times.

| suite | built on | known to `when` | landings that change it and do not ask for the suite | test time that would run, median |
|---|---|---|---|---|
| front, translate | tsir | yes | | |
| smt | tsir | no, now yes | 31 of 40 | 81 s in 20 files |
| drt | tsir | no | 17 of 40 | 1,245 s in 51 files, all of the measured ones |
| cli | tsir | no | 16 of 40 | 8,797 s in 103 files |
| cli | drt | no | 4 of 32 | 8,655 s in 94 files |
| cli | smt | no | 3 of 13 | 1,559 s in 20 files |
| cli | front | no | 75 of 115 | 6,275 s in 51 files |
| cli | translate | no | 89 of 121 | 8,758 s in 99 files |

These gaps of `drt` and `cli` are no news to the gate: `USED_BY` in `scripts/lib/gate-rules.mjs` holds them, and each gate names them. The sentinel runs all these test files after the landing. Whether one is closed is the coordinator's decision.

## Plan
1. The record gets the time that the run alone took.
2. A file has changed when its text is not that of its newest record, or its list in `packages/translate/test/recorded/requests` is not. In a check of a commit of main nothing counts as changed.

## Acceptance
- [x] A row: a file that was red alone and green in vitest starts by its real time the next time, before a shorter one; red without the change
- [x] A row: a short file whose text changed starts before a longer one that did not; one whose list of recordings changed too; red without the change
- [x] A row: of more changed files than places only so many go first, the longest of them, and the rest follow by length
- [x] A row: in a check of a commit of main the order is the longest first
- [x] The first five gates, by obj-O3: the seconds from the start of the suite until the last changed file of the front has its result
- [x] A row: a package whose `package.json` names another one has its suite asked for by a change of that one, or the gate names the gap; red for a new dependency
- [ ] `pnpm check` exits 0

## Handoff log

### 2026-12-31T07:59Z · a091-successor-2 · claimed → review
- Did: in `scripts/lib/test-reuse.mjs` the files that changed themselves go first, at most as many as there are places and the longest of them; then the longest first, also one that was red alone (its record keeps the time as `aloneMs`). A file has changed when no kept result has its text and its list of recordings; a result that was red alone says nothing. In a check of main, and when every file has a place at once, there is no such front. The run writes which files go first, and after how many seconds the last of them had its result.
- `smt-suite` runs when `packages/tsir/src/` changes.
- The gaps of `drt` and `cli`: decided by the coordinator, 2026-12-31. They stay with the sentinel, which runs these files after the landing and never pushes a red main; a task that is wide by its nature gets them by its hold. What would change the decision: one red drt or cli on main that such a change caused. The rule and its reason stand beside `USED_BY` in `scripts/lib/gate-rules.mjs`, with a pair that was missing there: tests of front load the sources of translate, so a gate names that gap too.
- `tests/gates-on-the-repository.test.ts`: a command that is cut off at its limit says so, and waits up to 100 s.
- Acceptance, on 844a9ce44: the gate parts `static-steps`, `source-readers`, `guards` and `source-rows` green, and 369 tests in 9 files, all run alone, none in vitest: test-reuse 117, gate-table 59, ci-scope 48, kept-results 43, gate-readers 35, test-reuse-changes 21, test-reuse-during 19, test-reuse-modules 19, gates-on-the-repository 8.
- Red before: the three new rows with `test-reuse.mjs` and `gate-rules.mjs` of e6596250e, 3 of 3 red.
- `guards` was red once on this branch: the new row of gate-table was not named in `SOURCE_ROWS`. It is now.
- Not run: `pnpm check`, and no gate of the merged tree.
- Tree: 844a9ce44 before this entry, on T-P6-749 (e6596250e); base 45b3246a9
- Baseline-only: no
- Probes: none
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: 844a9ce44
- Deviations: none
- Open: 1. The seconds of the front in the first five gates, by obj-O3 after the landing.
- Next: T-P6-760 stands on this branch.

### 2026-12-31T08:12Z · obj-O1-rev-262 · review → done
- **Approved:** 844a9ce44, which is d7ebd2f75 on the last head of T-P6-749: all 8 commits are equal in the range-diff.
- **Kind of change:** local: scripts and their tests. The gate runs the suites that it asks for on such a change; the sentinel runs the rest.
- **Read:** the whole diff. It changes the order of the files, and not whether one runs or is reused. A red run alone does not make a file known, so a repaired one goes first again. `aloneMs` stays out of the limits of the runs alone.
- **`smt-suite` for a change of `packages/tsir`:** closes the gap that I had found. The row over the `package.json` files is red for a pair that neither a `when` nor `USED_BY` knows.
- **Run by me:** nothing. By the author on 844a9ce44: the four gate parts, and 369 tests in 9 files, green; the three new rows red with the two scripts of e6596250e.
- **Open, by obj-O3 after the landing:** the seconds of the front in the first five gates.

### 2026-12-31T14:40Z · a091-successor-2 · note: the front in the first five gates
Seconds from the start of a suite until the last changed file at its front had its result, beside the seconds of the whole suite. All ten were green.

| gate | suite | files at the front | front | whole suite |
|---|---|---|---|---|
| 44067f0fe | cli | 1 | 276 s | 1,499 s |
| | script tests | 3 | 746 s | 1,625 s |
| | translate | 1 | 15 s | 523 s |
| 13aa38abf | front | 1 | 20 s | 888 s |
| 586c59f53 | drt | 8 | 342 s | 355 s |
| | front | 1 | 24 s | 1,677 s |
| | script tests | 5 | 775 s | 1,712 s |
| | cli | 8 | 273 s | 2,077 s |
| be857b503 | front | 3 | 58 s | 1,581 s |
| 37cf10c3e | script tests | 1 | 22 s | 741 s |

- In nine of the ten, the changed files had answered before half of the suite's time was over; in seven, within a fifth of it. The tenth is drt, whose front was its longest files.
- The front ends with its longest file. That is why the script tests took 746 and 775 s: a long file was among the changed ones.
- Not known: what the same gates would have taken without the front. No gate was run both ways, and none of the ten had a red file, so no saved time is shown here.
- Of be857b503 only the suite that had ended by 15:40 is here.
