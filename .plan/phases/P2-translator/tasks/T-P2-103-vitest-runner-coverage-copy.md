---
id: T-P2-103
title: "Stryker vitest-runner per-file coverage-copy fix (upstream or pnpm patch) so that isolate:false is possible, with identical mutant statuses"
phase: P2
lane: process
status: in-progress
owner: wf39-impl-T-P2-103
claimed_at: "2026-12-03T06:43:55Z"
size: M
priority: normal
depends_on: [T-P2-102]
human_gate: null
touches:
  - "patches/**"
  - "package.json"
  - "pnpm-lock.yaml"
  - "stryker.config.mjs"
  - "stryker.config.vitest.mjs"
  - ".reports/tsl/mutation-cost/coverage-copy-fix.md"
  - "tests/stryker-coverage-copy.test.ts"
  - "tests/stryker-lean-skip.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-103 — vitest-runner coverage-copy fix

> **Status:** `todo` · **Size:** M · **Lane:** process · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clause 13. **§7 exception (a):** the diff touches `package.json`, the lockfile and the stryker configs, so this is a solo merge with the implementer's one full check.

## Goal

`@stryker-mutator/vitest-runner` 10.1.1's per-file coverage copy no longer forces vitest isolation, through an upstream fix or, until it lands, a `pnpm patch`, so that `isolate: false` becomes possible, and the mutant statuses stay identical.

## Why

D-15 cuts cost at the root only where the profile justifies it (T-P2-102), and every such change must leave mutant statuses identical at the same commit.

## Read first

- T-P2-102's ranked table (cite the share it measures for per-file coverage copy and isolation; the fix is made whatever the share, and its speed-up is measured against that figure).
- `node_modules/@stryker-mutator/vitest-runner/dist/src/` (coverage collection), `stryker.config.vitest.mjs`.

## Deliverables

- An upstream issue/PR link (no network test), and a `pnpm patch` under `patches/` registered in `package.json` until it lands.
- `stryker.config.vitest.mjs` / `stryker.config.mjs`: `isolate: false` where the comparison allows it.
- `.reports/tsl/mutation-cost/coverage-copy-fix.md`: the equivalence comparison and the speed-up.

## Instructions

1. Write the fix; apply it as a pnpm patch.
2. At one commit, run one complete area per measured package with and without the fix; compare statuses per mutant key (T-P2-94).
3. Record the speed-up; state in the config comment that the comparison is re-run on every Stryker bump.

## Acceptance criteria

- [ ] IDENTICAL mutant statuses at one commit over one complete area per measured package (tsir, front, translate), compared by mutant key; the comparison recorded
- [ ] the speed-up is recorded in `.reports/tsl/mutation-cost/coverage-copy-fix.md`
- [ ] the re-run-on-every-Stryker-bump rule is written beside the patch registration
- [ ] `pnpm install --offline --frozen-lockfile` succeeds on a fresh worktree
- [ ] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's)

## Out of scope

- Other cost fixes (T-P2-104..106); any change to tests.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-103"; record D-15.
