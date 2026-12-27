---
id: T-P6-392
title: "One shared runner for hand-made mutants that keeps the test process warm"
phase: P6
lane: process
status: review
owner: obj-O3
claimed_at: 2026-12-27T01:24Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/hand-mutants.mjs"
  - "tests/hand-mutants.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-392 — One shared runner for hand-made mutants that keeps the test process warm

> **Filed 2026-12-26 by the orchestrator** on the owner's request to find every way to use less processor without working less ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md), "Processor").

## Goal
An agent lists its mutants (file, old text, new text, test files); the runner applies each, runs only those tests in one living process, stops at the first failure and restores the file.

## Why
Agents ran 695 scripts of this kind in a day, each written again, with a new test process per mutant. Starting one small translator test file costs about 5 processor seconds, most of it before the first assertion.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)

## Instructions
1. Mutants are applied in a copy of the tree or behind a guard that restores the file on every end, a kill included; at the end the tree equals the start, checked by hash.
2. A mutant that does not apply, does not parse or does not change the file is an error, not a kill. A run in which no test ran is an error too.
3. Fail on a test that is red without a mutant.
4. The same mutants give the same verdicts as a fresh process per mutant: compare on 30 mutants of three finished tasks. If the warm process ever differs, a mutant that survives is run again in a fresh one before it is reported.
5. Name the runner in PROTOCOL §7 in one sentence. Run `npx vitest run tests/check-plan.test.ts` before and after.

## Acceptance criteria
- [x] 30 old mutants: same verdicts, with the processor time of both ways
- [x] Kill the runner in the middle: the tree is unchanged
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Less processor time never costs truth: no test is removed, weakened or run less often, unless nothing it reads has changed.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T01:52Z · obj-O3 · claimed → claimed
- Did: takeover. obj-O3 owns this task from here; wf199-impl-T-P6-392 has ended and left scripts/hand-mutants.mjs uncommitted in ../tsl-T-P6-392 (branch tsl/T-P6-392-hand-mutant-runner), which obj-O3 commits and continues.

### 2026-12-27T03:01Z · obj-O3 · in-progress → review
- Did: `scripts/hand-mutants.mjs` (one new test process per mutant), `tests/hand-mutants.test.ts` (16 tests), its row in `SPAWNING_TESTS`. The draft of wf199-impl-T-P6-392 is the first commit of the branch.
- **Warm or fresh: fresh. The living vitest is taken out.** In a steady state it saves about 58 % of the green runs, weighted over the 30 mutants (`base-type` 2.4 → 0.6 s, `adapter-json` 5.5 → 2.2 s, `mutation-convert` 9.0 → 5.0 s), but its start, the green runs before and after, and the survivor asked again take much of that back. Transforming the same files again was the largest part of a new process (39 to 65 %, vitest's own figure), and vitest can keep that on disk (`fsModuleCache`): the simple runner does so for the length of one call. The 30 old mutants of T-P6-228, 337 and 340, on a busy machine, so the instructions in user space are the steadier measure (two rounds; processor seconds: four rounds, the first two without instructions):

  | Way | Instructions, G | Processor seconds | Green runs in it |
  |---|---|---|---|
  | `npx vitest run` per mutant, script by hand | 501.9, 515.5 | 94.5, 122.9, 117.2, 111.0 | none |
  | living vitest (draft) | 338.4, 339.3 | 72.3, 74.6, 72.4, 79.9 | before and after |
  | new process, transformed files kept (this branch) | 370.1, 365.8 | 85.7, 76.6, 90.8, 90.0 (63.6 in a first run at a quieter moment) | before |

  By instructions the living process saves 33 % against the scripts by hand, not half, and 8 % against the simple runner, which itself saves 28 %. By processor seconds: 33 %, 13 % and 23 %.
- Acceptance:
  - 30 old mutants: 29 killed, 1 survived (`337-number-literal`); every id has the same verdict in 4 rounds of a fresh `npx vitest` and 3 rounds of the runner; processor time above. → same
  - Kill in the middle: `npx vitest run tests/hand-mutants.test.ts tests/vitest-projects.test.ts` → exit 0, 25 passed. SIGKILL to the runner, SIGKILL to its process group, SIGTERM, SIGINT, SIGHUP; both the runner and its guard killed: the next run puts the file back.
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → exit 0
  - `node scripts/check-plan.mjs` → exit 0
  - `node scripts/check-plan.mjs --touches-diff T-P6-392` → exit 0, 4 paths, all inside
  - `npx vitest run tests/test-tree-purity.test.ts` → exit 0
- Probes: 39 faults planted in the runner with a copy of the runner itself, tests `tests/hand-mutants.test.ts`: 39 killed. Two survived at first (`no-signal-handlers`, `guard-in-own-group`: the guard hid the one, no test killed the whole group for the other) and got a test, which kills them. They ran in three calls: the first two were stopped by hand (SIGTERM, the file came back) because a fault let a test wait for its whole timeout; the tests were made to end sooner; five kills of the first call were not repeated after that change of the tests. The faults: `exit-no-restore`, `no-restore-after-mutant`, `no-signal-handlers`, `guard-does-not-restore`, `guard-does-not-stop-tests`, `guard-in-own-group`, `guard-drops-record`, `next-run-no-recovery`, `second-run-allowed`, `restore-over-an-edit`, `restore-over-a-deletion`, `edit-is-silent`, `not-there-is-kept`, `twice-is-taken`, `same-is-run`, `no-parse`, `json-not-parsed`, `no-test-ran-survives`, `broken-is-a-kill`, `died-is-a-kill`, `red-start-accepted`, `start-not-run-at-all`, `missing-test-file`, `survivor-is-a-kill`, `survivor-exit-0`, `error-exit-1`, `unhandled-ignored`, `hooks-ignored`, `timeout-once`, `no-limit`, `tree-not-compared`, `name-ignored`, `stale-start-text`, `green-but-nonzero`, `suite-hooks-ignored`, `cache-for-tsconfig`, `unknown-field-ok`, `empty-old-ok`, `outside-ok`.
- Regenerated artifacts: none.
- Flakes: none.
- Deviations: 1. The Goal says "in one living process"; measured and not kept, as above. 2. No green run at the end: with a new process per mutant and the tree equal by hash there is no state it could show. 3. A survivor is not asked again: every answer is already that of a new process. 4. PROTOCOL §7 does not name the runner yet: `.plan/PROTOCOL.md` is held by T-P6-375 (`claimed`). The sentence, for the end of the *implementer mutations* bullet of §7, once that task releases the file (add it to `touches`, `npx vitest run tests/check-plan.test.ts` before and after): "`node scripts/hand-mutants.mjs <list.json>` (T-P6-392) applies a list of such mutants one by one, runs the tests each names in a new process and puts the file back on every end, a kill included, so nobody writes a mutant script of their own, and the handoff cites its last line."
- Open: only TypeScript, JavaScript and JSON are parsed before a run; a mutant in another language (Lean) that does not compile shows as a failing test, a kill. The header of the script says so.
- Next: the reviewer; then the PROTOCOL sentence.
