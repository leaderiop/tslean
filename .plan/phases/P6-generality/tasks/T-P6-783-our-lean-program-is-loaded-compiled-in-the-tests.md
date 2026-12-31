---
id: T-P6-783
title: "Tests and the check of the recorded scenarios read our Lean program as text where the compiled one is there"
phase: P6
lane: process
status: claimed
owner: obj-O7
claimed_at: 2026-12-31T12:35Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/test/support/compiled-files.ts"
  - "packages/cli/test/lean-compiled-refused.test.ts"
  - "packages/cli/test/lean-compiled-files.test.ts"
  - "packages/cli/test/every-name-has-an-owner.test.ts"
  - "packages/cli/test/library-takes-no-part.test.ts"
  - "scripts/lean-scenarios.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-783 — Our Lean program is read as text where the compiled one is there

> **Filed under PROTOCOL §16** (O7), by the coordinator's order of 2026-12-31.

## Goal
Every start of our Lean program in tests and scripts loads the program as the repository compiled it, unless the text is what the row is about.

## Why
The program that audits (`lean/TsLeanJudge.lean`, T-P6-614) is loaded in compiled form only when the caller says which repository has it. Without that Lean reads about 2,000 lines of text again at each start. In `lean-compiled-refused` one start took 13 to 17 s; in `library-takes-no-part`, which names the repository, 4 to 7 s.

## Scope
1. `compiled-files.ts`, the helper of `lean-compiled-refused` and `lean-compiled-files`, does not name it.
2. `every-name-has-an-owner` asks Lean twice without it.
3. `scripts/lean-scenarios.mjs`, check-step 81, asks for all its scenarios without it.
4. Not changed: the runs that trust the code of a proof library, where `verify` believes no compiled file, and the row of `verdict` that compares the two forms.

## Acceptance criteria
- [ ] Each start of our program in `packages`, `features`, `tests` and `scripts` was looked at, and those that keep the text are named with the reason.
- [ ] Processor time before and after, measured in the same way.
- [ ] A place that goes back to the text is red.
- [ ] The recordings of the scenarios do not change.
