---
id: T-P4-26
title: "The mutation runner's own Stryker cap follows §14: 3 -> 2"
phase: P4
lane: drt
status: done
owner: wf76-impl-T-P4-26
claimed_at: 2026-12-14T16:18:32Z
size: S
priority: critical-path
depends_on: [T-P4-25]
human_gate: null
touches:
  - "scripts/mutation-runner.mjs"
  - "tests/mutation-runner.test.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
---

# T-P4-26 — The mutation runner's own Stryker cap follows §14: 3 -> 2

## Goal
`scripts/mutation-runner.mjs` admits a Stryker run only when fewer than **2** Stryker runs are on the machine, matching PROTOCOL §14 (commit ace99e9ac).

## Why
PROTOCOL §14 lowered the machine-wide Stryker cap from 3 to 2 on 2026-12-14: three runs at concurrency 8 held the load around 44–58 and starved every load-guarded full check (T-P6-05 waited over 3 h). The systemd runner still has `export const STRYKER_CAP = 3` (line 124) and comments at lines 83, 85 and 209 saying 3. The orchestrator keeps `tsl-mutation-runner.timer` paused until this merges.

## Read first
- `.plan/PROTOCOL.md` §14 (the Stryker cap paragraph).
- `scripts/mutation-runner.mjs`: `STRYKER_CAP`, `waitForSlot`, `strykerRunning`, the header comments near lines 80–90.
- `tests/mutation-runner.test.ts`: the `waitForSlot` tests.

## Deliverables
1. `STRYKER_CAP = 2`; the comments (lines ~83, ~85, ~209) say 2.
2. A test pins the default: `waitForSlot` with its default cap waits while 2 runs are live and admits at 1 (fake `countRunning`, `sleep`, `sampleLoad`; no real waiting, no Stryker).

## Instructions
1. Never stop, restart or edit the live `tsl-mutation-runner` unit or `~/.local/state/tsl-mutation-runner`.
2. Never run Stryker in tests.

## Acceptance criteria
- [x] `npx vitest run tests/mutation-runner.test.ts` → passes, including the default-cap test (which fails with `STRYKER_CAP = 3`)
- [x] `pnpm check` exits 0 (reviewer §9 step 5; solo merge, `scripts/**`)

## Pitfalls
- Don't change `LOAD_LIMIT` or the concurrency formula; only the cap.

## Out of scope
- Any other runner behaviour. Mutation testing on CI (owner decision 2026-12-13: none).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-14 orchestrator: filed
- Filed after T-P4-25 merged (1c8e10e46), following the §14 cap change ace99e9ac.

### 2026-12-14T17:55Z · wf76-impl-T-P4-26 · in-progress → review
- Did: `scripts/mutation-runner.mjs`: `export const STRYKER_CAP = 2` (was 3); the header comments (lines 83, 85) and the `waitForSlot` doc comment (line 209) say 2. `LOAD_LIMIT`, `concurrencyFor` and every other behaviour unchanged. `tests/mutation-runner.test.ts` ("load back-off (PROTOCOL §14)"): the two existing `waitForSlot` tests that encoded cap 3 now encode cap 2 (waits at 3 and 2 runs, admits at 1; admits at load exactly 24 with 1 run), and a new test `the default cap is 2 (PROTOCOL §14, 2026-12-14): waits while 2 runs are live and admits at 1 (T-P4-26)` pins `STRYKER_CAP === 2` and drives `waitForSlot` with its default cap (fake `sampleLoad`, `countRunning`, `sleep`, `log`; no real waiting, no Stryker), asserting the samples, two sleeps and the back-off log lines `(limit 24, cap 2)`.
- Acceptance:
  - `npx vitest run tests/mutation-runner.test.ts` exit 0, 63 passed (63), including the default-cap test.
  - `pnpm check` exit 0 (implementer run under §7 exception (a), the diff touches `scripts/**`; `run-check: all steps passed`; vitest 3 failed | 16227 passed (16230), the 3 failures are the KNOWN-FAILURE `evaluate-decision.differential` tests). Left unticked: the acceptance line is the reviewer's (§9 step 5).
  - Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 (`front hygiene: ok`); `node scripts/check-plan.mjs` exit 0 (703 tasks valid, warnings only: active touch overlaps of other tasks and the branch's stale trackers).
  - Pre-review gate: no `packages/<pkg>/` in the diff; no check-step reads `STRYKER_CAP` (`grep -l mutation-runner scripts/check-steps/*.mjs` empty; `scripts/mutation-policy.mjs` only mirrors `requestDir`), so no step-only run beyond the full check.
- Tree: 323c124b7c027eab21792a23743579775a9d6600; base 688552e83 (main with the claim).
- Baseline-only: yes (3 KNOWN-FAILURE evaluate-decision.differential tests only).
- Probes: mutation `STRYKER_CAP = 2` → `3`: killed by `the default cap is 2 … (T-P4-26)` and `waits while the load is above 24 or 2 Stryker runs are on the machine, and never gives up` (`-t "load back-off"`: 2 failed, 5 passed). No other guard or branch added or changed. Survivors: none.
- Regenerated artifacts: unchanged.
- Flakes: none.
- Evidence: this entry; full-check log in the worktree `.tmp/full-check.log` (scratch).
- Deviations: 1. `scripts/mutation-runner/tsl-mutation-runner.service` line 13 still has the comment "3 Stryker runs are on the machine (PROTOCOL §14)". It is outside `touches`, is a comment only (parseUnit drops comments; no behaviour), and the task says never to edit the live unit, so it was left alone; follow-up for the orchestrator to fix in a plan or a small task (not filed by me).
- Open: none beyond deviation 1. The orchestrator keeps `tsl-mutation-runner.timer` paused until this merges.
- Next: solo merge (`scripts/**`); reviewer runs §9 step 5. The old cap-3 tests were edited, not layered, because they asserted admission at 2 live runs, which is now wrong.

### 2026-12-14T19:25Z · wf76-rev-T-P4-26 · review → done (reviewer, approved, train: solo)
- Verdict: approved. Solo exception: the diff touches `scripts/**` (§7 exception (a)), so the reviewer ran the full gate once and merges alone (§9 step 5).
- §9.1 diff: `git diff --stat main...HEAD` = the task file, `scripts/mutation-runner.mjs`, `tests/mutation-runner.test.ts` (all in touches); tracker diff empty. `STRYKER_CAP = 2`; comments at lines 83, 85, 209 say 2; `LOAD_LIMIT`, `concurrencyFor` untouched (Pitfall respected). Old cap-3 tests edited, not layered (correct: they asserted admission at 2 live runs). Deliverable 2 test uses fake load/count/sleep/log, no real wait, no Stryker.
- Deviation 1 judged: accepted. `scripts/mutation-runner/tsl-mutation-runner.service` line 13 still says "3 Stryker runs" in a comment. Verified `~/.config/systemd/user/tsl-mutation-runner.service` is a symlink to the primary checkout's copy of that file, so editing it is editing the live unit (forbidden by Instruction 1) and it is outside touches; comment only. Follow-up for the orchestrator (a plan commit fixing the comment), not a bounce.
- Deviation 2 (claim made by the implementer): consistent with main (claim commit 688552e83).
- §9.2 acceptance: `npx vitest run tests/mutation-runner.test.ts` exit 0, 63 passed (63).
- §9.3 reviewer mutations (independent), each with `-t "load back-off"`: `STRYKER_CAP = 3` → killed (2 failed: "waits while ... 2 Stryker runs" and "the default cap is 2"); `STRYKER_CAP = 1` → killed (worker crashes: the default-cap test never admits); `running < cap` → `running <= cap` → killed (same 2); `waitForSlot` default `cap = STRYKER_CAP` → `cap = 3` → killed (same 2). Survivors: none.
- §9.4 cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 (`front hygiene: ok`); `node scripts/check-plan.mjs` exit 0 (703 tasks valid, warnings only: overlaps of other tasks, stale trackers on the branch). Pre-review gate: no `packages/<pkg>/` in the diff; no check-step reads the runner.
- §9.5: branch already on main 688552e83 (no rebase needed); R4: no regenerated artifacts listed. Full `pnpm check` once, detached, started at load 18.7: all 95 check-steps ok; vitest 4 failed | 16226 passed (16230): the 3 KNOWN-FAILURE `evaluate-decision.differential` tests plus `packages/front/test/scale-sweep.test.ts > ... 10,000 interfaces, each with an object literal ...` (timing, growth 5.01 vs bound 5, load ~28 at the end of the run; untouched package). §11 rule 10: re-run alone once, `npx vitest run packages/front/test/scale-sweep.test.ts -t "10,000 interfaces, each with an object literal"` → 1 passed; loadavg before 28.15 28.64 28.17, after 32.74 29.67 28.52. Load flake, not this diff.
- Baseline-only: yes (3 KNOWN-FAILURE tests; plus one timing flake that passed alone, recorded above).
- Next: merge (ff-only), regenerate both trackers on main; the orchestrator may resume `tsl-mutation-runner.timer`.
