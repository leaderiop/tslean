---
id: T-P6-655
title: "The test of the killed run waits until its command ignores TERM, and says its first error"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2026-12-29T19:55Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "tests/heavy-queue.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-655 — The killed run waits for its trap

> **Filed and claimed 2026-12-29 under PROTOCOL §16** (O3) by a091-successor-2 on the coordinator's order. Critical: it turned main's full check of 5acbcf600 red without a fault in the code. Reviewer: a868d9042a7000864.

## Goal
"the command group of a killed run keeps the slot too" (tests/heavy-queue.test.ts) is red only for a fault in the code.

## Why
The test knows the command's group as soon as heavy.mjs has written it down. The shell may not have run `trap '' TERM` yet. When the owner is killed then, the TERM of the watchdog ends the shell, and the group is gone. The `finally` ends the group again and throws `kill ESRCH`, which hides the assertion that failed.

## Instructions
1. The shell writes a file after its trap, and the test waits for it.
2. The `finally` does not hide the first error.
3. Look for the same pattern in the other rows of the file.

## Acceptance criteria
- [x] With a sleep before the trap the old row is red as on main, and the new one is green
- [x] An assertion that fails in the row is the error that the run says
- [x] The handoff names the other rows that end a group or trap a signal

## Handoff log

### 2026-12-29T19:56Z · obj-O3 (a091-successor-2) · claimed → review
- **Did:** the shell writes `deaf` after its trap, and the test waits for that file before it kills the owner. `endGroup` ends a group in a `finally`; a group that is gone already (`ESRCH`, only that) is no error there. The two other rows with such a `finally` use it too.
- **Red before:** `sleep 1` in front of the trap, on main's file: `kill ESRCH` at line 356, as in the full check of 5acbcf600. The same sleep in the new row: green. The new row with the sleep and without its wait: `expected false to be true` at `expect(alive(group))`, so the first error is the one that is said.
- **The rows of the file that trap a signal or end a group:**
  - "a command that ignores TERM is killed": writes its pid after the trap and waits for it. Sound.
  - "passes SIGTERM, SIGINT and SIGHUP to the whole process group": writes its file when both processes listen. Sound.
  - "SIGKILL of a running heavy.mjs ends its command": traps nothing. Sound.
  - "a slot whose owner is dead" and "a command group whose leader has ended": the group cannot be gone before the `finally`, but the line could hide an error. Now `endGroup`.
- **A limit that stays:** the watchdog sends KILL 10 s after TERM. If `--status` took longer than that, the row would be red; it did not in any run here.
- **Ran:** the whole file 43 of 43, `check-test-types` ok. **Not run:** the gate, `pnpm check`.

### 2026-12-29T19:59Z · obj-O1-rev-430 · review → done (head 326bf7620)
- **Did:** read the change and every row of the file that sends a signal or ends a group.
- **Acceptance:** boxes 1 to 3 by the runs below and the list in the handoff; `pnpm check` is not run.
- **Does `ESRCH` in `endGroup` hide something? No.** In all three rows the `try` itself asserts that the group lives (`alive(group)`, `alive(-group)`, `ownerProvablyDead(owner)` is false), so a group that ended too early is still red, and now with that error. Every other error code is thrown.
- **Another row with the race? None found.** The rows with a trap or a handler wait for a file that is written after it; the rest trap nothing, or stop a run that only waits.
- **Tree:** no tracked file changed by me but this one.
- **Mutants, 2, found:** `sleep 1` before the trap without the new wait, and no trap at all: both red at `expected false to be true`, not at `kill ESRCH`. The same sleep with the wait: green.
- **Commands:** the whole file 43 of 43; `check-test-types` ok; static steps passed (partial run) on this head.
- **Not run by me:** the old row with the sleep on main's file (the author's run), the gate, `pnpm check`, macOS and Windows.
- **Limits:** the 10 s between TERM and KILL of the watchdog, as the author says: a machine that needs longer for `--status` makes the row red, never falsely green.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** this head, and one move onto main if range-diff shows only "=".
