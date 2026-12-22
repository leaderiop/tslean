---
id: T-TRK-46
title: "A plain `pnpm check` starts no Stryker while D-21 defers mutation: the default profile skips what the `ci` profile skips"
phase: TRK
lane: process
status: done
owner: wf126-impl-T-TRK-46
claimed_at: 2026-12-22T12:51Z
size: S
priority: normal
depends_on: [T-PIPE-12]
human_gate: null
touches:
  - "scripts/lib/check-profile.mjs"
  - "scripts/run-check.mjs"
  - "scripts/check-steps/65-mutation.mjs"
  - "scripts/check-steps/README.md"
  - "tests/run-check.test.ts"
  - ".tasks/decisions/D-21-defer-mutation-runs.md"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-21]
findings: [T46]
fulfils: []
relates: [T-P4-22, T-TRK-20]
---

# T-TRK-46 — No Stryker in `pnpm check` by default until the D-21 deferral ends

> **Filed 2026-12-22 under PROTOCOL §6 step 5** by the wave orchestrator on `main`, from the human owner's message of 2026-12-22: "we should not run stryker in check". **Checked (V8):** T-PIPE-12 (active) lists `scripts/run-check.mjs`, so this task depends on it.

## Goal
`pnpm check` with no environment variable starts no Stryker run, mutant run or enumeration while D-21 is in force. An explicit `TSL_CHECK_PROFILE=local` still runs everything, for the one full check that ends the deferral.

## Why
- D-21 item 6 and PROTOCOL §14 ask every agent to prefix `TSL_CHECK_PROFILE=ci`. An agent that read the protocol before 2026-12-22, or forgets the prefix, still runs step 68 and the Stryker-starting test files.
- Measured on 2026-12-22 in T-PIPE-12's review check (1-minute load 35 to 49): step 68 alone took 949 s, before the vitest phase.

## Findings addressed
- T46: closed in full.

## Decision
- D-21 item 6. This task makes the gate apply it by default; it does not change what D-21 requires at the end.

## Read first
- `scripts/lib/check-profile.mjs`, the profile parts of `scripts/run-check.mjs`, `vitest.config.ts`, `tests/run-check.test.ts`, `scripts/check-steps/65-mutation.mjs`.

## Deliverables
- One named constant in `scripts/lib/check-profile.mjs` states that mutation is deferred (D-21). While it is true, an unset or empty `TSL_CHECK_PROFILE` skips `CI_SKIPPED_STEPS` and `CI_EXCLUDED_TESTS` locally too. Explicit `ci` and `local` keep their meaning; any other value is still an error.
- The profile line, the skip lines and the summary name the true reason (D-21 locally, the 2026-12-13 decision on CI).
- The knob's row in `scripts/check-steps/README.md` and D-21 item 6 say so. D-21 item 6 also says that ending the deferral means flipping the constant.

## Tests replaced (deleted / moved)
- **Changed:** the default-profile cases of `tests/run-check.test.ts`.
- **New:** both values of the constant, and explicit `local` running everything while mutation is deferred.
- **Kept unchanged:** the `ci` cases, and the cases that pin `TSL_CHECK_PROFILE=local`.

## Acceptance criteria
- [x] `npx vitest run tests/run-check.test.ts tests/mutation-gate.test.ts tests/mutation-equivalents.test.ts` → exit 0
- [x] `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 68-test-time-budget` with `TSL_CHECK_PROFILE` unset → exit 0, prints the skip line with the D-21 reason and starts no Stryker
- [x] `node scripts/check-plan.mjs` exits 0
- [x] `pnpm check` exits 0 with `TSL_CHECK_PROFILE` unset, and its log shows step 68 and each `CI_EXCLUDED_TESTS` file skipped (§7 exception (a): the diff touches `scripts/**`)

## Pitfalls
- `vitest.config.ts` applies the exclusion through the same module: do not add a second switch.
- Nothing may be skipped silently: every skipped step and file prints its line.
- Do not run step 68 or the excluded files to prove the `local` side; assert the selection instead.

## Out of scope
- Deleting any mutation tooling or test; the mutation runner; the PROTOCOL text (its `TSL_CHECK_PROFILE=ci` command stays valid).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-22T13:49Z · wf126-impl-T-TRK-46 · in-progress → review
- Did: `scripts/lib/check-profile.mjs` gains the constant `MUTATION_DEFERRED = true`. While it is true, an unset or empty `TSL_CHECK_PROFILE` outside CI resolves to a third, internal profile `deferred` (not accepted as a `TSL_CHECK_PROFILE` value): it skips, excludes and refuses what `ci` does, and names D-21. `scripts/run-check.mjs` prints the reason of the profile in its banner, skip lines and summary. `scripts/check-steps/65-mutation.mjs` refuses `TSL_MUTATION=pr|nightly` under it too. The knob's README row and D-21 item 6 say so. `vitest.config.ts` is unchanged: it reads the same module.
- Acceptance:
  - `npx vitest run tests/run-check.test.ts tests/mutation-gate.test.ts tests/mutation-equivalents.test.ts` → exit 0, 3 files, 147 passed
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 68-test-time-budget`, profile unset → exit 0; prints "68-test-time-budget: skipped while mutation testing is deferred (D-21; TSL_CHECK_PROFILE=local runs it)"; the only step that ran is slot-wait. Run before the full check was started.
  - `node scripts/check-plan.mjs` → exit 0
  - `pnpm check`, `TSL_CHECK_PROFILE` unset (§7 exception (a), 1 run, detached, started at 1-minute load 23.16) → exit 0. Ratchet: 17417 tests, 0 unexpected failures, 3 known failures still failing. Summary: 98 steps, "1 step(s) skipped and 6 test file(s) excluded while mutation testing is deferred (D-21)"; step 68 and each of the 6 `CI_EXCLUDED_TESTS` files have their line. The box is left for the reviewer's own run (§9 step 5, solo).
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs --touches-diff T-TRK-46` exit 0, 7 paths, all inside; `--step 65-mutation 66-mutation-attestation 67-mutation-policy` exit 0; `tests/{pipe-12-lean-scripts,run-check-known-failures,check-plan,check-dod-table,vitest-projects}.test.ts` pass; `TSL_CHECK_PROFILE=ci npx vitest run tests/run-check.test.ts` 26 passed (it passes under the `ci` profile too). No `packages/*` path is in the diff.
- Tree: 773606ddc36f6d6ece549b6b5bdee6aff068a3d2 (commit d67de0513, the tree of the full check; this entry's commit changes only the task file); base a3f36ebc2. `main` has moved since (T-P6-77 merged, T-P6-80 claimed): no common path; the reviewer rebases.
- Baseline-only: yes
- Probes: 16 hand-applied mutants, 16 killed, all in `tests/run-check.test.ts` (mutation → killing test):
  - constant set to false; default always `local`; default always `deferred`; `GITHUB_ACTIONS` branch removed → the `checkProfile` cases (both values of the constant, and the pin)
  - `skipsMutation` true for `ci` only → "the deferred profile skips the same step and files"; true always → "local (TSL_CHECK_PROFILE=local, …)"
  - `deferred` accepted as an explicit value → "refuses any other value"
  - `skipLine` always the CI reason; step line, summary step line, summary suffix, or banner with the CI reason → "the default while mutation is deferred: 68 prints its D-21 line"
  - excluded-file line, summary file line without the profile → "the vitest phase names each excluded file". These 2 survived the first round; that test was added for them.
  - step 65: deferral refusal removed → "TSL_MUTATION=pr or nightly with the profile unset"; refusal under `local` too → "locally the pr mode is not refused"
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: `.tmp/full-check.log` in the worktree (gitignored scratch)
- Deviations:
  1. Touches gained `scripts/check-steps/65-mutation.mjs` by plan commit d13d5e006, before the edit: without it, `TSL_MUTATION=pr|nightly` with the profile unset would still start Stryker, which D-21 item 6 forbids and `ci` already refuses.
  2. The `local` side is asserted by selection only (`vitest list`, a scratch step directory, a throwing `runStryker`); no Stryker, step 68 or excluded file was run.
- Open: `.reports/tsl/ci/README.md` (T-P4-22's evidence, outside touches) still says "Locally (`local`, the default) nothing is skipped"; true when it was written, stale while the constant is true. Not edited.
- Next: solo review (§7 exception (a)). An excluded file run directly now needs `TSL_CHECK_PROFILE=local`, or vitest finds no test file; this concerns any task that touches `scripts/drt-mutation.mjs` (T-P2-138 is active) and must run `tests/drt-mutation-post-state.test.ts` (§14).

### 2026-12-22T14:39Z · wf126-rev-T-TRK-46 · review → done
- Verdict: **approved**, train: solo (§7 exception (a): `scripts/**`). Rebased without conflict; `git range-diff` shows the four commits unchanged.
- Diff: matches the Deliverables; one switch, read by `scripts/run-check.mjs`, `vitest.config.ts` and step 65. Tracker diff empty; `--touches-diff T-TRK-46` exit 0 (7 paths). Deviation 1 (step 65) accepted: amended on `main` before the edit, and needed for D-21 item 6. Deviation 2 accepted: the task asks for selection only.
- Acceptance, re-run with `TSL_CHECK_PROFILE` unset on 6e8880fea:
  - the 3 vitest files → exit 0, 147 passed
  - `--step 68-test-time-budget` → exit 0, prints the D-21 skip line, the only timed step is slot-wait
  - `node scripts/check-plan.mjs` → exit 0
- Full gate, once, on 6e8880fea (tree ef84ed3f3, base c99ea4d7b): `TSL_CHECK_PROFILE=ci pnpm check` (the §14 command, which satisfies a task's `pnpm check`) → exit 0; ratchet 17428 tests, 0 unexpected failures, 3 known failures; 98 steps; step 68 and the 6 excluded files each have their skip line. Started at 1-minute load 23.95.
- What ticks the last box for the unset profile: I did **not** run a second full check with it unset. The implementer's unset log (worktree scratch, removed with the worktree; exit 0) shows the D-21 line for step 68 and for each of the 6 files, and I checked that unset and `ci` select the same: `vitest list --filesOnly` is byte-identical (612 files; `local` has 618, the difference being exactly the 6 files), and step 68 is skipped under both.
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `--step 65-mutation 66-mutation-attestation 67-mutation-policy` → exit 0.
- Probes: `TSL_MUTATION=pr` and `nightly` through `run-check.mjs --step 65-mutation`, profile unset → exit 2 naming D-21, no Stryker; `TSL_CHECK_PROFILE=deferred` → refused, exit 2.
- Mutations: 14 hand-applied, 14 killed, 0 survivors, all by `tests/run-check.test.ts`: `skipsStep` or `excludedTests` for `ci` only; any truthy `GITHUB_ACTIONS`; the deferral beating an explicit `local`; the deferral beating `GITHUB_ACTIONS`; `run-check.mjs` or `vitest.config.ts` ignoring the constant; the reason without its way out; skipped step or excluded file not recorded; step 65 not refusing `nightly`, or refusing with exit 0; a second step in the skip list; the banner saying `local`.
- `main` moved during the gate to 7c81febbb (T-PIPE-EXIT: plan, glossary and report files only, no code); re-run after the rebase: `node scripts/check-plan.mjs`, `tests/check-plan.test.ts` and `tests/run-check.test.ts`, exit 0.
- Baseline-only: yes
- Regenerated artifacts: none listed, none changed (R4 not applicable)
- Open: `.reports/tsl/ci/README.md` still says a local run skips nothing by default; stale while the constant is true, outside touches, not blocking.
