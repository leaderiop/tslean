---
id: T-P6-117
title: "While mutation runs are paused, the ci profile also skips the tests of the mutation gate"
phase: P6
lane: process
status: done
owner: wf138-impl-T-P6-117
claimed_at: 2026-12-23T18:30Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/lib/check-profile.mjs"
  - "tests/run-check.test.ts"
  - ".tasks/decisions/D-21-defer-mutation-runs.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-117 — While mutation runs are paused, the ci profile also skips the tests of the mutation gate

> **Filed 2026-12-23 by the orchestrator** after the owner's message of the same day ("a better solution to have a better developement experience, we are wasting a lot of time").

## Goal
Full checks do not spend time on the scripts of a gate that is paused (D-21).

## Why
`tests/mutation-gate.test.ts` starts no Stryker, but runs git many times: 997.6 s in the overloaded check of wf136-train-4, beside other tests.

## Decision
- This is finding T4 of `.tasks/FINDINGS.md` again (the full check is slow and oversubscribes the machine). It is filed in P6 so that the running programme exit T-TRK-EXIT is not reopened. Related: T-TRK-46.
- D-01 (the full check stays a gate every task can rely on). No assertion is removed and no merge skips the full check.

## Read first
- `scripts/lib/check-profile.mjs` (`CI_EXCLUDED_TESTS`), D-21, T-TRK-46

## Instructions
1. Add `tests/mutation-gate.test.ts` to the files the ci profile skips, with its reason. Keep check-steps 65 to 67: they took about 13 s, and they guard the scope lists that tasks still edit.
2. Record in D-21 that the file returns when mutation runs do, and that `TSL_CHECK_PROFILE=local` still runs it.

## Acceptance criteria
- [x] `TSL_CHECK_PROFILE=ci npx vitest list tests/mutation-gate.test.ts` lists nothing, and with `local` it lists the tests
- [x] The tests of the profile pass
- [x] `node scripts/check-plan.mjs` exits 0
- [x] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- The skip must not reach the local profile.

## Out of scope
- Deleting tests.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23T19:25Z · wf138-impl-T-P6-117 · in-progress → review
- Did: `scripts/lib/check-profile.mjs`: new list `DEFERRED_EXCLUDED_TESTS` (`tests/mutation-gate.test.ts`), excluded under `ci` and the default profile only while `MUTATION_DEFERRED` is true, never under `local`; its skip line names D-21 in both. `tests/run-check.test.ts`: one new test, the expected lists and count extended, no assertion removed. D-21 item 7.
- Acceptance:
  - `TSL_CHECK_PROFILE=ci npx vitest list tests/mutation-gate.test.ts` → exit 0, 0 lines; with `local` → exit 0, 107 tests
  - `npx vitest run tests/run-check.test.ts tests/vitest-projects.test.ts` → exit 0, 34 passed
  - `node scripts/check-plan.mjs` → exit 0; `--touches-diff T-P6-117` → 4 paths, all inside
  - `TSL_CHECK_PROFILE=ci pnpm check` box: left unticked, deferred to §9 step 5. The implementer's own run (§7 exception (a), `scripts/**`) → exit 0; ratchet 18119 tests, 0 unexpected failures, the 3 known ones
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `npx vitest run tests/check-plan.test.ts` → 0, 235 passed; `TSL_CHECK_PROFILE=ci TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint 65-mutation 66-mutation-attestation 67-mutation-policy` → 0. No package touched, no generator input changed.
- The skipped file is green today: `TSL_CHECK_PROFILE=local npx vitest run tests/mutation-gate.test.ts` → exit 0, 107 passed in 14.9 s at load 24. The 997.6 s of the filing is contention, so expect a saving between those two figures.
- Tree: 3b5a53fd040056b84f60259580536f76e5bd7633 (commit cebf3446d, the tree of the full check; this entry only adds the task file); base ca662e1f4
- Baseline-only: yes
- Probes (mutation → killing test, all in `tests/run-check.test.ts`), 5 run, 5 killed: the deferred list dropped → "CI skips exactly step 68…" and 5 more; excluded even when not deferred → "the tests of the paused mutation gate are excluded only while…"; excluded under `local` too → the same and "the ci file set…"; D-21 reason dropped under `ci` → the same and "the vitest phase names each excluded file…"; the deferral condition inverted → 6 tests
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: commit cebf3446d
- Deviations: 1. A separate list instead of an entry of `CI_EXCLUDED_TESTS`: that list is by definition (and by the audit test) the files that start Stryker, PROTOCOL §14 forbids running those alone, and the separate list makes the file return by itself when `MUTATION_DEFERRED` is set to false. 2. `scripts/run-check.mjs` still prints "excludes 7 Stryker-launching test file(s)", and one of the 7 starts no Stryker. The wording is left alone because the file is outside `touches` and T-P6-115 and T-P6-118 list it.
- Open: while the file is skipped, a regression in the code it tests does not turn a full check red. D-21 item 7 asks a task that changes that code to run the file under `local`; nothing enforces it.
- Next: reviewer: the diff matches §7 exception (a), so §9 step 5 allows a solo merge.

### 2026-12-23T20:15Z · wf138-rev-T-P6-117 · review → done (approved, train: solo)
- Verdict: **approved**. Solo merge: the diff matches §7 exception (a) (`scripts/**`), so the full gate ran here (§9 step 5).
- Diff: 4 paths, all inside `touches` (`--touches-diff T-P6-117` → 0); tracker diff empty; no test or assertion deleted; the local profile excludes nothing (Pitfall).
- Acceptance, re-run:
  - `npx vitest list tests/mutation-gate.test.ts` → exit 0 each: `ci` 0 lines, profile unset 0 lines, `local` 107 tests
  - `npx vitest run tests/run-check.test.ts tests/vitest-projects.test.ts` → exit 0, 34 passed
  - `node scripts/check-plan.mjs` → exit 0
  - `TSL_CHECK_PROFILE=ci pnpm check` → exit 0, on the rebased tree 48d62361c (commit 7a837780b, base 013fb4e8f), started at load 21: 18165 tests, 0 unexpected failures, 3 known; 98 steps ok
- Cheap gates on the same tree: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/run-check.mjs --step 10-plan-lint 65-mutation 66-mutation-attestation 67-mutation-policy` (ci, `TSL_PARTIAL_OK=1`) → 0, 8.3 s; `npx vitest run tests/run-check.test.ts tests/vitest-projects.test.ts tests/check-plan.test.ts` → 0, 269 passed
- The skipped file, run under `local` on that tree → exit 0, 107 passed, 15.5 s
- Main moved during the full check, by plan commits only (T-P6-120 filed): rebased; `check-plan.mjs` and `tests/check-plan.test.ts` re-run before the merge.
- Baseline-only: yes
- Mutations: 9 run, 9 killed, all by `tests/run-check.test.ts`: the deferred list replaces the CI list; the deferral default is false; `mutation-equivalents` added to the list; step 65 skipped too; `vitest.config.ts` ignores the deferral; `run-check.mjs` does not print the file; the file moved into `CI_EXCLUDED_TESTS`; only the default profile excludes it; every CI line names D-21. Probe: `MUTATION_DEFERRED = false` lists the 107 tests under `ci`, unset and `local`.
- Regenerated artifacts (R4): none listed, none changed
- Flakes: none
- Deviations: 1 (separate list) accepted: mutation "file moved into `CI_EXCLUDED_TESTS`" fails the audit test, so instruction 1 could not be followed literally without weakening that audit, and the separate list returns by itself. 2 ("7 Stryker-launching test file(s)") accepted as wording only: `scripts/run-check.mjs` is outside `touches`; the next task that edits it should say "7 mutation test file(s)". 3 (implementer full check) is required by §7 exception (a).
- Open: as the implementer states, no gate enforces running the skipped file when its code changes; D-21 item 7 asks for it, and D-21 item 6 requires a full `local` run when the deferral ends.
