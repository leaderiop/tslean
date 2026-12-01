---
id: T-P2-66
title: "Enforce the Stryker score gate per PR in CI (TSL_MUTATION=pr, DoD merge-gate 45)"
phase: P2
lane: process
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P2-16, T-P2-63, T-P2-64, T-P2-65]
human_gate: null
touches:
  - ".github/workflows/check.yml"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-66 — Enforce the Stryker score gate per PR in CI

> **Status:** `todo` · **Size:** S · **Lane:** process · **Priority:** normal
> **Found by:** the review of T-P2-16 (wf21-rev-T-P2-16, 2026-12-01, finding 1), filed by wf21-impl-T-P2-16.

## Goal

A pull request that changes a measured source of `@ts-lean/tsir`, `@ts-lean/front` or `@ts-lean/translate` fails CI when Stryker scores the changed files below 80: something runs `scripts/check-steps/65-mutation.mjs` with `TSL_MUTATION=pr`.

## Why

T-P2-16 landed the gate mechanics (DoD merge-gate 45): the step has a PR-scoped mode (`TSL_MUTATION=pr`, the measured sources changed since `TSL_MUTATION_BASE`) and a whole-package mode (`TSL_MUTATION=nightly`). Nothing selects either: `.github/workflows/check.yml` runs plain `pnpm check` on `pull_request` (`TSL_MUTATION` unset → consistency check only), and the nightly schedule is T-P4-08 (human gate H-10). So the ≥ 80 score is enforced nowhere. T-P2-16's Instruction 1 asked for "nightly (T-P4-08) plus a PR-scoped incremental run"; this task is the PR-scoped half. It waits for T-P2-63/64/65: while the packages are below 80 (tsir 64.48 % on 2026-12-01; `builtins/catalogue.ts` 35.9 %), a PR-scoped run would fail most PRs that touch these packages.

## Read first

- `scripts/check-steps/65-mutation.mjs`, `stryker.config.mjs`, `stryker.config.gate.mjs` and T-P2-16's handoff.
- DoD merge-gate row 45 and the Planned-gates row in `spec/process/definitions-of-done.md`.

## Instructions

1. Measure the PR-scoped runtime on a few recent PR diffs (`TSL_MUTATION=pr TSL_MUTATION_BASE=<base>`) under the §14 load guard. A CI job needs `git fetch` of the base ref so that `git diff <base>...HEAD` works (`actions/checkout` with `fetch-depth: 0`).
2. Add a CI job (or step) on `pull_request` that runs `node --input-type=module -e '…m.run()…' ./scripts/check-steps/65-mutation.mjs` with `TSL_MUTATION=pr` and `TSL_MUTATION_BASE=origin/${{ github.base_ref }}`; keep `pnpm check` itself fast (the step stays consistency-only there).
3. Update the DoD merge-gate row 45, the Planned-gates row ("score not yet enforced" → enforced per PR) and the 65-mutation.mjs header with a CCR.

## Acceptance criteria

- [ ] a CI job runs the step with `TSL_MUTATION=pr` on `pull_request` (cite the workflow lines)
- [ ] a probe PR diff that changes a measured source below 80 fails the job; one with no measured source change passes ("nothing to mutate")
- [ ] the DoD row 45 and the Planned-gates row state the enforcement, with a CCR
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- The nightly whole-package run (T-P4-08, H-10).
- Raising the scores (T-P2-63/64/65).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · wf21-impl-T-P2-16 · created
- Filed per PROTOCOL §6 step 5 from T-P2-16 review finding 1 (the per-PR score enforcement the spec claimed did not exist). Whether T-P2-EXIT depends on it is left to the orchestrator.
