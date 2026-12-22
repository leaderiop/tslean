---
id: T-TRK-46
title: "A plain `pnpm check` starts no Stryker while D-21 defers mutation: the default profile skips what the `ci` profile skips"
phase: TRK
lane: process
status: in-progress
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
- [ ] `npx vitest run tests/run-check.test.ts tests/mutation-gate.test.ts tests/mutation-equivalents.test.ts` → exit 0
- [ ] `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 68-test-time-budget` with `TSL_CHECK_PROFILE` unset → exit 0, prints the skip line with the D-21 reason and starts no Stryker
- [ ] `node scripts/check-plan.mjs` exits 0
- [ ] `pnpm check` exits 0 with `TSL_CHECK_PROFILE` unset, and its log shows step 68 and each `CI_EXCLUDED_TESTS` file skipped (§7 exception (a): the diff touches `scripts/**`)

## Pitfalls
- `vitest.config.ts` applies the exclusion through the same module: do not add a second switch.
- Nothing may be skipped silently: every skipped step and file prints its line.
- Do not run step 68 or the excluded files to prove the `local` side; assert the selection instead.

## Out of scope
- Deleting any mutation tooling or test; the mutation runner; the PROTOCOL text (its `TSL_CHECK_PROFILE=ci` command stays valid).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
