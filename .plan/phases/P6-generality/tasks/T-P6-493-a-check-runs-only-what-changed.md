---
id: T-P6-493
title: "A check of an unchanged commit still takes 305 seconds"
phase: P6
lane: process
status: claimed
owner: obj-O3-rev-409
claimed_at: 2026-12-28T09:37Z
size: M
priority: critical-path
depends_on: [T-P6-477, T-P6-480, T-P6-482, T-P6-483]
human_gate: null
touches:
  - ".plan/PROTOCOL.md"
  - "packages/smt/test/solver-memory.test.ts"
  - "scripts/check-gate-readers.mjs"
  - "scripts/check-steps/53-loop-examples.mjs"
  - "scripts/check-steps/60-typecheck-packages.mjs"
  - "scripts/check-steps/66-mutation-attestation.mjs"
  - "scripts/check-steps/67-mutation-policy.mjs"
  - "scripts/check-steps/70-front-hygiene.mjs"
  - "scripts/check-steps/71-tsir-determinism.mjs"
  - "scripts/check-steps/72-tsir-goldens.mjs"
  - "scripts/check-steps/73-assumptions.mjs"
  - "scripts/check-steps/74-corpus-lean.mjs"
  - "scripts/check-steps/77-regeneration.mjs"
  - "scripts/check-steps/78-lean-determinism.mjs"
  - "scripts/check-steps/79-source-maps.mjs"
  - "scripts/check-steps/80-drt-pr.mjs"
  - "scripts/check-steps/81-lean-scenarios.mjs"
  - "scripts/check-steps/82-lean-seam.mjs"
  - "scripts/check-steps/83-builtin-ids.mjs"
  - "scripts/check-steps/84-translate-imports.mjs"
  - "scripts/check-steps/85-extract-callers.mjs"
  - "scripts/check-steps/86-drt-mutation-fresh.mjs"
  - "scripts/check-steps/87-mutation-demo-copy.mjs"
  - "scripts/check-steps/88-census-generality-fresh.mjs"
  - "scripts/check-steps/89-generality-proofs.mjs"
  - "scripts/check-steps/89-unsound-programs.mjs"
  - "scripts/check-steps/90-report-claims.mjs"
  - "scripts/check-steps/README.md"
  - "scripts/lib/declared-inputs.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/step-child.mjs"
  - "scripts/lib/step-lanes.mjs"
  - "scripts/lib/suite-record.mjs"
  - "scripts/lib/test-record-clock.mjs"
  - "scripts/lib/test-record-trace.c"
  - "scripts/lib/test-record.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/run-check.mjs"
  - "tests/blocking-calls-guard.test.ts"
  - "tests/check-order.test.ts"
  - "tests/check-slots.test.ts"
  - "tests/declared-inputs.test.ts"
  - "tests/gate*.test.ts"
  - "tests/heavy-guards.test.ts"
  - "tests/memory-scope.test.ts"
  - "tests/pipe-11-lean-run.test.ts"
  - "tests/run-check.test.ts"
  - "tests/step-lanes.test.ts"
  - "tests/step-record.test.ts"
  - "tests/suite-record.test.ts"
  - "tests/support/**"
  - "tests/test-record.test.ts"
  - "tests/test-reuse-commands.test.ts"
  - "tests/with-main-lock.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-493 — A check runs only what has changed

> **Filed 2026-12-28T09:37Z under PROTOCOL §16** by obj-O3-rev-409, on the coordinator's order, a slice of O3. **Reviewer: af5dd0310fcfda82d.**

## Goal
On a quiet computer, a full check in which nothing changed takes less than 60 s, and one after a change of code at least 80 s less than now. No check looks at less than before.

## Why
Measured by the coordinator at b37204072, twice (`~/.local/state/tslean-sentinel/b37204072.log`, `b37204072-again.log`):

| run | whole | vitest | `89-unsound-programs` | `88-census-generality-fresh` |
| --- | --- | --- | --- | --- |
| after a change of code | 470 s | 211 s | 100 s | 52 s |
| again, nothing changed | 305 s | 124 s | 81 s | reused |

- **Step `89-unsound-programs`** runs `packages/translate/test/unsound-programs.test.ts` with vitest, and the vitest phase of the same check has that file too. In the second run the phase reused the file's result while the step ran it.
- **Steps run one after the other**, before the vitest phase: a long one has the machine nearly alone.
- **18 test files never get a record**, so they run each time: gate 97 s, gate-together 54 s, declared-inputs 48 s, heavy-guards 42 s, with-main-lock 30 s, gate-together-made 26 s, memory-scope 23 s, suite-record 20 s, solver-memory 12 s, run-check 7 s, check-plan 6 s, and seven short ones. The longest is a floor for the phase.
- **The reasons in the log:** asks git about this repository; reads how busy the machine is; asks how full a disk is; red alone but green in vitest; a known failure.

## Read first
- `scripts/run-check.mjs` (order of the phases), `scripts/lib/test-reuse.mjs`, `scripts/lib/declared-inputs.mjs`, `scripts/lib/step-record.mjs`; T-P6-375, T-P6-118; T-P6-479, which changes three of the same files

## Instructions
1. In a full check the programs of `89-unsound-programs` run once. The step alone (`--step`, a gate) still runs them. The daily check without reuse still runs them.
2. A long step that has to run does so beside the vitest phase, within the limits of memory and processor that hold now.
3. For each file without a record: write down why. Where a test builds a repository of its own, its answer depends on the scripts, the test and the tools: take the question to this repository, the disk or the load out of the test, or declare the input exactly. A file that truly asks about this repository stays as it is.
4. No declared input that is a guess: a wrong record is worse than the time it saves.
5. A file that is red alone and green in vitest: find out why, before anything else is done with it.
6. `tests/gate.test.ts` is split, so that it is no longer the longest file; first measure what its 133 tests spend their time on.

## Acceptance criteria
- [ ] Two full checks of one commit on a quiet computer: the second takes less than 60 s
- [ ] A check after a change of code takes at least 80 s less than 470 s
- [ ] A table: each of the 18 files, why it had no record, and what it has now
- [ ] For each file that gets a record: a change of each kind of thing its answer depends on makes it run again
- [ ] A red unsound program still makes the full check, the step alone and a gate red
- [ ] The number of tests is the same before and after the split of `gate.test.ts`

## Out of scope
- `check-plan`, `gates-on-the-repository` and other files whose question is this repository's own state
- `evaluate-decision.differential`, a known failure

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
