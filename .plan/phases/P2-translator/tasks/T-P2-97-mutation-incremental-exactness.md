---
id: T-P2-97
title: "Incremental exactness wrapper: AST strict-inside-test-body reuse rule, sidecar and seed pruning"
phase: P2
lane: process
status: in-progress
owner: wf45-impl-T-P2-97
claimed_at: "2026-12-11T11:14:06Z"
size: M
priority: normal
depends_on: [T-P2-96]
human_gate: null
touches:
  - "scripts/mutation-incremental.mjs"
  - "scripts/check-steps/65-mutation.mjs"
  - "stryker.config.gate.mjs"
  - "stryker.config.mjs"
  - "tests/mutation-gate.test.ts"
  - "tests/mutation-incremental.test.ts"
  - "tests/fixtures/mutation-incremental/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-97 — Incremental exactness wrapper

> **Status:** `todo` · **Size:** M · **Lane:** process · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clause 7. **§7 exception (a):** the diff touches `scripts/**` and a stryker config, so this is a solo merge with the implementer's one full check.

## Goal

Stryker's incremental mode is used only when reuse is provably exact: a sidecar records (base commit, input hash) beside `incremental.json`, and a wrapper either keeps the seed, prunes test files from it, or deletes it, by one mechanical rule.

## Why

Stryker 10.1.1 locates a test only by its start position and closes its range at the next test's start, so edits to a test file's prelude, helpers, imports, `vi.mock` calls, fixtures or describe-level hooks are attributed to no test, and `mutantCanBeReused` keeps stale kills. The adversarial review showed a weakened shared assertion helper would leave every mutant it used to kill marked Killed. Proposal B's rule (in-scope `src` changes allowed) was rejected as unsound. D-15 adopts one rule, enforced by code, never by agent judgement.

## Read first

- D-15 Decision 7 and Rejected; `incremental-differ.js` (`collectReusableTestInfo`, `closeLocations`), `mutantCanBeReused`.
- The input-hash function of T-P2-96 (`scripts/mutation-ledger.mjs`).

## Deliverables

- `scripts/mutation-incremental.mjs`: `decideReuse(base, head)` returning `keep`, `prune(testFiles)` or `cold`, and a sidecar writer/reader (`.reports/tmp/stryker/<pkg>/incremental.sidecar.json`: base commit, input hash).
- `stryker.config.mjs` / step 65 call the wrapper before any incremental run; `TSL_STRYKER_INCREMENTAL=1` without a valid decision runs cold.

## Instructions

1. Reuse from baseline B at head T is allowed only if all hold: B..T changes only the package's `*.test.ts` files; every changed hunk of every changed test file lies **strictly inside the body of a single `test()` or `it()` call**, found by a TypeScript-AST parse of both sides (not Stryker's start-to-next-start ranges); no test was added, removed or renamed outside that rule; every other hashed input (T-P2-96's input hash minus those test files) is identical.
2. A test file with **any** hunk outside a test body (module prelude, helpers, imports, `vi.mock`, fixtures, describe-level `beforeEach`/`beforeAll`/`afterEach` hooks) loses its `testFiles` entry from the seed, so every Killed mutant whose killers include a test in that file re-runs.
3. Any other input change deletes the seed (cold run). Resuming an interrupted run at an identical hash is allowed.

## Acceptance criteria

- [ ] a weakened shared assertion helper in a test file forces re-runs of the mutants that file's tests killed — test
- [ ] an edited describe-level `beforeEach` forces re-runs of the affected kills — test
- [ ] each invalidating path class (package `src`, workspace-dependency `src`, test support, fixtures, vitest setup/config, stryker configs, skip list, register, lockfile, versions) forces a cold run — test per class
- [ ] an in-body-only edit permits reuse — test
- [ ] a resume at an identical hash permits reuse — test
- [ ] `npx vitest run tests/mutation-incremental.test.ts tests/mutation-gate.test.ts` green
- [ ] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's)

## Out of scope

- The ledger and verifier (T-P2-96); PR-mode selection (T-P2-66).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-97"; record D-15.
