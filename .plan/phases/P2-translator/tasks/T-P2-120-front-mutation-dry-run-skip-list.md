---
id: T-P2-120
title: "Front's mutation run completes its dry run on the committed config: classify the 45 failing tests, list the source-text ones in stryker.config.skip.json"
phase: P2
lane: process
status: in-progress
owner: wf50-impl-T-P2-120
claimed_at: "2026-12-12T10:39:31Z"
size: S
priority: normal
depends_on: [T-P2-103]
human_gate: null
touches:
  - "stryker.config.skip.json"
kpis: []
adrs: []
evidence: []
---

# T-P2-120 — Front's mutation run completes its dry run on the committed config

> **Status:** `todo` · **Size:** S · **Lane:** process · **Priority:** normal
> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clauses 2 and 5 (the dry run must be green). Filed by wf49-impl-T-P2-64 (PROTOCOL §6 step 5) from T-P2-64's census (2026-12-12). T-P2-102's Finding 1a and T-P2-103's open item, never filed until now.

## Goal

`TSL_STRYKER_PACKAGE=front npx stryker run stryker.config.mjs` passes its initial (dry) test run on `main` with no `TSL_STRYKER_SKIP_FILE`, so the T-P2-101 runner, the T-P2-94 enumerator and every front area task can run front at all. Every test the skip list gains reads front's own source text (the rule `stryker.config.vitest.mjs` states for `SOURCE_TEXT_TESTS`); any other failing test is fixed, not skipped.

## Why

T-P2-102 (Finding 1a, `.reports/tsl/mutation-cost/raw/front-dry-run-failures.json`) found that 45 front tests fail in the instrumented sandbox and `stryker.config.skip.json` lists only 2 front names, so front's committed mutation run stops at its dry run. T-P2-103 fixed the out-of-heap half (Finding 1b) and left this half open. T-P2-64's census (2026-12-12, `main` c641b568) had to pass those 45 names through `TSL_STRYKER_SKIP_FILE` to get a plan; with them the dry run was green (7,762 tests, 22 min 51 s, net 1,321 s). By describe block: 28 "named kills: the wraps the sampled sweep does not pick (T-CHK-13)", 6 "the raw checker types are not exported by tsapi.ts", 3 "a panic in the type collection refuses one declaration (T-CHK-13)", 2 "a set-aside enum refuses its members (T-CHK-47)", and one each of the T-CHK-14/T-CHK-40/T-CHK-47 census survivors, the 17 reached survivors (T-CHK-13), front hygiene's self-test and "size: a wide module is a result (T-CHK-16)".

## Read first

- `stryker.config.vitest.mjs` (`SOURCE_TEXT_TESTS`, `TSL_STRYKER_SKIP_FILE`, `SKIP_SETUP`); `stryker.config.gate.mjs` (the skip-list consistency check of check-step 65: every listed name must still exist).
- T-P2-102's handoff and `.reports/tsl/mutation-cost/README.md` Finding 1; T-P2-68's handoff (why source-text tests are skipped by name).

## Instructions

1. Re-derive the list at the head: one front dry run with `disableBail` (T-P2-102's method, `.reports/tsl/mutation-cost/README.md` "Method" step 3), under the §14 load guard and the Stryker cap. Record the failing names.
2. For each failing test, show why it fails in the sandbox. A test that reads front's own source text (an import or call-site scan, a listed-site register, a source copy patched by text such as the panic-injection harness) goes into `stryker.config.skip.json` under `front`, by exact full name. A test that fails for any other reason is a finding: file it (§6 step 5) instead of skipping it.
3. Run the committed config's dry run once more without `TSL_STRYKER_SKIP_FILE` and show it green.

## Acceptance criteria

- [ ] the classification table (name, reason, source-text yes/no) is in the handoff, and every name added to `stryker.config.skip.json` is a source-text test
- [ ] `node scripts/mutation-enumerate.mjs --package front --json > .tmp/front-plan.json` exits 0 with `TSL_STRYKER_SKIP_FILE` unset (the dry run is green)
- [ ] `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation` exits 0 (every skipped name still exists)
- [ ] `npx vitest run tests/mutation-gate.test.ts` green
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Never skip a test that can tell mutants apart: D-15 Decision 13 forbids dropping or weakening tests. Only tests whose input is the instrumented source text (identical for every mutant of a file) qualify.
- The threshold, the `mutate` set and the profile table do not change here.

## Out of scope

- The cost of front's static mutants (T-P2-121); the score (T-P2-64 and its areas).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12 · wf49-impl-T-P2-64 · created
- Filed from T-P2-64's census: front's committed mutation run cannot pass its dry run without the 45 names of T-P2-102's skip file. Every front area task (T-P2-122..135) and the front attestation depend on this.
