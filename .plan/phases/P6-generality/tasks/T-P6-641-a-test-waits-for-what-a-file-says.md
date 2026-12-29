---
id: T-P6-641
title: "A test that reads what another process writes waits for the content, not for the file"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2026-12-29T16:37Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/test/lean-wall-reach.test.ts"
  - "packages/cli/test/oracle-build.test.ts"
  - "packages/translate/test/oracle-process.test.ts"
  - "tests/mutation-runner-calibration.test.ts"
  - "tests/compare-outputs.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-641 — A test waits for what a file says

> **Filed and claimed 2026-12-29 under PROTOCOL §16** (O3) by a091-successor-2 on the coordinator's order, from a red row that a506a7f575ffdb1ad found.

## Goal
No test reads a file of another process between its creation and its first line.

## Why
`packages/cli/test/lean-wall-reach.test.ts` found the file `key` empty at a load of about 65 and was green alone. The watcher's `> key` creates the file before it writes, and the test asks only whether it is there. A shell's `>>` and `writeFileSync` do the same, for a shorter moment.

## Instructions
1. Look at every test that waits for a file and then reads it. Those that only ask whether it is there are right as they are.
2. Write beside and rename, or wait for the content. No longer limit in place of that.
3. `lean-wall-reach`: the watcher looks through the processes one by one, with three programs for each. Say what happens when the reader has ended before the watcher comes to it.

4. Added on the coordinator's question which remembered red-alone verdicts still have a cause: `tests/compare-outputs.test.ts` makes a file old by the clock of the process, which is years ahead in a run alone, and `prune` counts by the clock of the files (T-P6-624). The test uses the clock of the files.

## Acceptance criteria
- [ ] The four files wait for the content
- [ ] Each repair is shown with a writer that is slow between the creation and the first line: red before, green after
- [ ] The handoff lists the tests that were looked at and need nothing
- [ ] `tests/compare-outputs.test.ts` is green alone

## Handoff log
