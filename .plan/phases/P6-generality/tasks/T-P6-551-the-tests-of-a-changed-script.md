---
id: T-P6-551
title: "The author of a changed script runs the tests that import it, before the review"
phase: P6
lane: process
status: claimed
owner: obj-O2
claimed_at: 2026-12-28T19:32Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - ".plan/PROTOCOL.md"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/affected-tests.mjs"
  - "tests/affected-tests.test.ts"
  - "tests/gate-table.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-551 — The tests of a changed script

> **Filed 2026-12-28T18:53Z under PROTOCOL §16** by obj-O2, on the coordinator's order, a slice of O3. Found by the joint gate of T-P6-532.

## Goal
A change under `scripts/` names its own tests, by a command and not by the author's memory.

## Why
- §7 asks the author for the suite of every package that the diff touches, and for the check-steps. For `scripts/` it names no test file. The author chooses by hand.
- T-P6-532 changed `scripts/lib/drt-mutant-run.mjs`. The author and the reviewer ran the tests they thought of. `tests/drt-mutation-key.test.ts` imports that file and was not among them; it was red in the check `script-tests` of the joint gate, after four other branches had been stacked with it.
- `source-readers` in `scripts/lib/gate-rules.mjs` is for tests that list the sources of every package. This test is not of that kind, and `script-tests` did find it. The gap is before the gate.
- Vitest knows the answer: with only the four changed scripts of T-P6-532 edited, `npx vitest list --filesOnly --changed HEAD` names 11 files of 1,062, this one among them, in about a second. With `package.json` or `vitest.config.ts` in the diff it names all files, so it has to be asked for the scripts alone.

## Instructions
1. §7, pre-review gate: for changed files under `scripts/`, the author runs the test files that import them, as a command names them. Write down the command.
2. The command leaves out files that make vitest name everything, and says so.
3. Say what it cannot see: a test that starts a script by its path, or copies it, and does not import it. If a text search for the script's name among the tests closes that at a small price, add it.

## Acceptance criteria
- [ ] For the diff of T-P6-532 the command names `tests/drt-mutation-key.test.ts`
- [ ] It names it although `vitest.config.ts` or `package.json` is in the diff
- [ ] `npx vitest run tests/check-plan.test.ts` → exit 0
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
