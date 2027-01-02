---
id: T-P6-885
title: "A test file runs once in a gate, and not again in a second check of it"
phase: P6
lane: process
status: claimed
owner: obj-landing-2
claimed_at: 2027-01-02T08:51Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/gate.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/gate-words.mjs"
  - "scripts/tests-of-packages.mjs"
  - "scripts/run-check.mjs"
  - "tests/gate-table.test.ts"
  - "tests/gate-stages.test.ts"
  - "tests/test-reuse-commands.test.ts"
  - "tests/support/gate-world.ts"
  - "scripts/lib/red-before.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "scripts/test-record.mjs"
  - "tests/red-before.test.ts"
  - "vitest.config.ts"
  - "scripts/lib/old-compiled.mjs"
  - "scripts/lib/no-key.mjs"
  - "scripts/new-worktree.mjs"
  - "scripts/check-steps/80-old-compiled-files.mjs"
  - "tests/no-key.test.ts"
  - "tests/old-compiled.test.ts"
  - "tests/check-steps-fail.test.ts"
  - "tests/pipe-11-lean-run.test.ts"
  - "tests/same-installation.test.ts"
  - "tests/test-record.test.ts"
  - "tests/test-reuse-modules.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-885 — A file that two checks of a gate ask for runs once

> **Filed 2027-01-02 under PROTOCOL §16** (O3) by obj-landing-2, by order of the coordinator. Reviewer: a92d7a85af4dcdf1b.

## Goal
In one gate a test file runs once for equal inputs and settings. A second check that asks for it takes that result, red or green.

## Why
`script-tests` takes every test file that loads a changed script, and the suites of the packages run the same files. A check takes over only what is kept already, so two that run side by side both run the file. In the gate of 6f6aaa6c3 (2027-01-02, 08:50 to 09:49) 82 test files ran in two checks, and the shorter runs of them add up to 12,351 s:

| File | One check | The other |
|---|---|---|
| packages/front/test/unlinked-names | front-suite 1,144 s | script-tests 908 s |
| packages/cli/test/build-beside | script-tests 759 s | cli-suite 663 s |
| packages/front/test/another-program | front-suite 714 s | script-tests 625 s |
| packages/cli/test/kept-library | script-tests 666 s | cli-suite 542 s |

The two copies also run at the same moment and slow each other and the rest. `another-program` took 165 s in an earlier round.

## Instructions
1. Say for each pair of checks that share test files whether they run them under the same settings: the version of Node, environment, configuration, limits. Under other settings it is another run and stays, or the settings are made equal. The task says which.
2. A check leaves out, before it starts, the files that another check of the same gate runs. That is simpler to prove right than waiting for a file.
3. The log of the check that leaves a file out names it and the check that has it. Its result counts for both, red as well as green. A file whose run was interrupted, or that is missing from the results, is run and never taken as green.
4. At its end the gate compares by name: each file that a check ought to cover has a result of this gate or a valid record. One that is missing makes the gate red.
5. Measure the repeated seconds over the rounds of the last three days, before and after.

6. (2 January, decided by the coordinator after the measurement of three days.) A test file that was red for a real cause in a long check of a gate within the last 14 days joins the first stage of its suite. Nobody keeps the list: the gates write it, and a file leaves by itself when its days are over. Only a file with a changed input runs. The first stage gets at most 3 minutes longer; who does not fit runs first in the second stage, the likeliest red first. The log of a round names them. A history that is missing or cannot be read leaves the stages as they are, and the log says so.

7. (2 January, ordered by the coordinator.) Before its first stage the gate asks whether the build of Lean in its worktree is whole and made from its sources, by the rule of the recorder: one function for the gate, the full check and a new worktree. If not, it is made so once, in the queue, and the log says so; if that fails, the gate is red with the name of the module. The last lines of a gate name how many test files ran without a key, their seconds and the most frequent reason, and more than five lost keys make a loud line.

8. (2 January, ordered by the coordinator after the red gate-readers on 5bc098a4b.) The looks of the run that translates the shared modules go on the list of a test file without the helpers in JavaScript that another file gives by its imports. A look goes only when each file that can reach the helper has it by its own imports.

## Acceptance criteria
- [ ] The settings of the checks that share files are compared, and the answer stands here
- [ ] Rows: a file of two checks runs once; its red makes the gate red; an interrupted one runs; a missing one is red by name
- [ ] Rows for the red files of the last days: one that comes in, one that leaves, one that does not fit, and a history that is missing or cannot be read
- [ ] Rows for the build of Lean: a module that a broken build left out, one that is older than its source, a library that is missing, one that does not build; and for the last lines
- [ ] Each rule has a mutant by hand that is killed
- [ ] The repeated seconds of three days, before and after
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Files that run again in a later gate because they have no key.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
