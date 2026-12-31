---
id: T-P6-733
title: "The suites of a gate begin beside its quick checks, and a red quick check ends them"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2026-12-30T21:12Z
size: S
priority: critical-path
depends_on: [T-P6-730]
human_gate: null
touches:
  - "scripts/gate.mjs"
  - "tests/gate-stages.test.ts"
  - "scripts/lib/check-slots.mjs"
  - "tests/heavy-guards.test.ts"
  - "tests/support/gate-world.ts"
  - "tests/gate.test.ts"
  - "tests/support/gate-world.ts"
  - "vitest.config.ts"
  - "scripts/lib/declared-inputs.mjs"
  - "tests/declared-inputs.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-733 — The suites begin beside the quick checks

> **Filed 2026-12-30 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order.

## Goal
A gate is as long as its build of Lean and its longest suite. The quick checks add nothing to it when they are green.

## Why
Today each stage waits for the whole one before: quick checks, build of Lean, suites, what judges their records. The quick checks take 42 to 62 s (d038954d3: 62, 8402a5d78: 62, a1d30df4a: 47), and nothing else runs in that time.

**Calculated gain: the time of the quick checks, 42 to 62 s for each gate.** With a build of Lean it is the shorter of the two.

## Scope
1. The build of Lean begins with the quick checks. The suites begin when it is green, or at once when there is none. What judges the records still waits for all.
2. A quick check that is not green ends the build and the suites that run, with their whole process groups, and no other begins. The gate waits until they are gone. An ended check has no record, as if it had not begun. One that had its own result by then keeps it.
3. The other quick checks go on to their end, as today, so that one gate shows all that are red.
4. Memory: a suite still begins only when `heavy.mjs` finds enough of it free. The quick checks have no place in that queue and need about 2 GiB.

## Acceptance
- [x] Rows: a suite begins while a quick check runs; none begins before the build is green; a red quick check ends a suite and what it started, no record stays, and the next gate runs it; a suite that was green before keeps its record; what judges the records waits for the quick checks
- [x] The clock of a gate before and after, measured on one tree, beside the calculated gain. It lands only with at least half of that
- [ ] `pnpm check` exits 0

## Handoff log
- 2026-12-30 (a091-successor-2, obj-O3): to review, code in the two commits before this one, on top of T-P6-730.
  - `runAll` in `scripts/gate.mjs` runs the quick checks beside the build and the suites. A quick check that is not green ends those that run, through the class `Together`, and the gate waits in `groupGone` until their process groups are gone. An ended check leaves no record.
  - **The clock**, old against new on one tree, in turns, all quick checks and one suite (`legacy-determinism`), no records kept between the runs:

    | pair | old | new | gained | calculated: the shorter of quick checks and suite |
    |---|---|---|---|---|
    | 1 | 194 s | 79 s | 115 s | 70 s |
    | 2 | 130 s | 67 s | 63 s | 52 s |
    | 3 | 87 s | 58 s | 29 s | 35 s |

    The load of the machine fell from 92 to 53 during these runs, which helps the later ones, so the first pair says more than is true. The third pair is the least, with 83 % of what was calculated.
  - **Memory.** All quick checks together held at most 4.5 GiB (one run, 128 samples of all processes below the gate). That is what now comes on top of the suites, for the first minute of a gate. The suites do not overlap each other more than before: the queue of `heavy.mjs` admits them, and it starts one only while enough memory is available. By measured peaks two gates and main's check together were 85 of 93 GiB. With both gates in their first minute just when their suites and main's check are at their peaks, it would be 94. I did not measure when a suite has its peak. What guards the machine is the queue: a suite starts at 16 GiB available or more, and 4.2 more for each suite that has just begun. With cli at 24 GiB there is no room for this.
  - Two rows of `tests/gate.test.ts` said the old order and say the new one now.
  - Run by me: static-steps, source-readers, the eight gate test files and vitest-projects (211 passed), `check-gate-readers.mjs --any --since 0`: green.
  - **No planted mistakes: they need the user's word, which this task does not have.** Not run: a whole gate with all its suites, a full check. So the gain in a whole gate is not measured.
- 2026-12-30 (a091-successor-2, obj-O3): repaired after the review of a868d9042a7000864: the queue did not count the memory of the quick checks.
  - A gate puts a note beside the slots while its quick checks run (`noteBeside` in `scripts/lib/check-slots.mjs`): they may take 4.5 GiB in all, and these are their process groups. Every run that asks for memory, of any gate and also main's check, asks for that less what the groups hold already.
  - The note takes no slot and waits for nothing. It goes with the last quick check, with its gate, and by the next run in the queue when the gate was killed. No variable carries it, so no key changes.
  - `--status` of `heavy.mjs` shows it. The header of `gate.mjs` says that the stress part outlives a red quick check.
  - Rows: in heavy-guards with made-up memory, in gate-stages with a gate whose suite outlives its quick checks. The gates of the tests have a queue of their own now, else they would hold back real runs.
  - A checkout without this change does not see the note and starts as before.
- 2026-12-30 (a091-successor-2, obj-O3): second repair for a868d9042a7000864: a note that cannot be written ends no gate. `noteBeside` throws nowhere, the gate says the reason once, and the queue goes by what it knows. A row in gate-stages has a file at the place of the slot folder, and a folder that goes away while the checks run; it is red on the code before. On the head before this repair (45ce53e33): 370 rows of the 11 gate and queue files, static-steps, source-readers, `check-gate-readers` over 1,225 files, all green.

### 2026-12-30T22:37Z · obj-O1-rev-430 · review → done (head 4a39e968623625cebc2b532e73967f5dade3c03c)
  - **Did:** read the change of `scripts/gate.mjs` and `scripts/lib/check-slots.mjs` and the tests, in three heads. On the first one (0e68fe447) the queue did not count the memory of the quick checks, a condition of the coordinator; on the second (45ce53e33) a note that could not be written would have ended the gate. Both are repaired.
  - **Acceptance:** both rows met; the clock is the author's measurement, at least 83 % of what was calculated. Whole suites: in the gate.
  - **Tree:** 4a39e9686, packages installed offline.
  - **Probes:** I ended real commands the way the gate does (the same start, SIGTERM to the group, and the wait until it is gone) and looked for each process seen before by its number and start time. The Lean step `library`: 32 processes in 3 groups, none left after a second. A run of `heavy.mjs` in a real scope with a child in a session of its own: 6 processes in 4 groups, none left, the scope inactive. A run that still waited in the queue: none left.
  - **Memory:** each suite has its own limit. The queue starts one with 16 GiB available and what the live suites may still take, and now also 4.5 GiB for the quick checks of each gate, less what they hold. That the whole stays below 93 GiB is not proven by this, and is not asked.
  - **Commands:** gate-stages, gate, heavy-guards, check-slots, gate-together, import-layers: 215 passed. The static steps of the gate: passed. gate-stages five times more on 0e68fe447: green. `check-gate-readers.mjs --any --since 0`: ok, 1,224 of 1,225 files; the one without a record was gate-stages, which the last commit changed.
  - **By the author, not repeated by me:** `check-gate-readers.mjs` with 1,225 of 1,225 on this head; source-readers; the other gate test files; two gates with a really red quick check beside a real suite, `legacy-determinism` and `drt-suite`, after which nothing was left running.
  - **Not run by me:** a whole gate with all its suites, and a real suite of vitest ended in its scope: mine did not get its turn in the queue. No planted mistakes.
  - **Limits:** the stress part of the front suite outlives a red quick check, as before. A checkout without this change does not see the note.
  - **Recordings, regenerated artifacts, flakes, baseline-only:** none.
  - **Valid for:** 4a39e9686 and a move of it that changes no line of these files. T-P6-738 changes `gate-together.mjs` and tests/support/gate-world.ts too: there the variables of both stay, `PATH` and `TSL_SLOT_DIR`.

### 2026-12-31T03:05Z · a091-successor-2 · note: the measured gate
- Measured in the green gate of place 1 (930019bbd, 2026-12-31, 03:23:32 to 03:55:15; T-P6-683, 722, 739 and 745; load 50 to 90): the quick checks took 62 s, the build of Lean 114 s, and both began at 03:23:32. The suites began at 03:25:26, after 114 s. One after the other it would have been 176 s.
- So the suites began 62 s earlier, the upper end of the calculated 42 to 62 s. That the build is no slower beside the quick checks is not measured: there is no gate of the same content from before.
