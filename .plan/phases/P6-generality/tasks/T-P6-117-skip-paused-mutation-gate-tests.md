---
id: T-P6-117
title: "While mutation runs are paused, the ci profile also skips the tests of the mutation gate"
phase: P6
lane: process
status: in-progress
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
- [ ] `TSL_CHECK_PROFILE=ci npx vitest list tests/mutation-gate.test.ts` lists nothing, and with `local` it lists the tests
- [ ] The tests of the profile pass
- [ ] `node scripts/check-plan.mjs` exits 0
- [ ] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- The skip must not reach the local profile.

## Out of scope
- Deleting tests.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
