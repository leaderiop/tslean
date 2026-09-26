---
id: T-M0-13
title: "Modular check runner: auto-discovered check steps"
phase: M0
lane: process
status: review
owner: codex-a
claimed_at: 2026-09-26T07:13:23Z
size: M
priority: critical-path
depends_on: [T-M0-01]
human_gate: null
touches:
  - "scripts/run-check.mjs"
  - "scripts/check-steps/**"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-091
---

# T-M0-13 — Modular check runner: auto-discovered check steps

> **Status:** `review` · **Size:** M · **Lane:** process · **Priority:** critical-path
> **Depends on:** [T-M0-01](T-M0-01-baseline-and-freeze.md)
> **Unblocks:** [T-M0-04](T-M0-04-fixture-typecheck-gate.md), [T-M0-11](T-M0-11-workspace-skeleton.md), [T-M0-12](T-M0-12-plan-lint.md), [T-P1-01](../../P1-lean-core/tasks/T-P1-01-lake-setup.md), [T-M0-15](T-M0-15-idiom-freeze-ratchet.md), [T-M0-16](T-M0-16-planned-gates.md)

## Goal

`scripts/run-check.mjs` runs its existing hand-ordered legacy chain, then auto-discovers `scripts/check-steps/NN-<slug>.mjs` modules in numeric order (each exports `{ title, run() }`), so later tasks add a gate by adding **one new file** instead of editing the shared runner.

## Why

Review B4: 12 tasks edited `scripts/run-check.mjs`, which made parallel lanes mutually exclusive under PROTOCOL §3.4. A step directory removes the hotspot.

## Read first

- `scripts/run-check.mjs` (STATIC_PRE, EARLY_STEPS, TAIL)
- [CONVENTIONS › check steps](../../../CONVENTIONS.md)

## Deliverables

- the discovery loop in run-check (bands: 10–19 static, 40–49 Lean prep, 50–59 Lean builds, 60–69 package typecheck/tests, 70–79 front-end/TSIR, 80–89 DRT/SMT, 90–99 reports)
- a README comment in `scripts/check-steps/` explaining the bands
- a DoD note + CCR row

## Instructions

1. Keep the legacy chain byte-for-byte in behaviour. The new steps run after it, except the static band (10–19), which runs first.

## Acceptance criteria

- [x] `pnpm check` exits 0, with output identical to before plus a 'check-steps: 0 modules' line
- [x] a scratch module `scripts/check-steps/99-scratch.mjs` that exits 1 makes `pnpm check` fail (describe it; delete it)
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Step modules must be idempotent, and must not write tracked files.

## Out of scope

- Converting legacy steps into modules (not needed)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-26T07:22Z · codex-a · in-progress → review

- Did: added strict, numerically ordered discovery for `scripts/check-steps/NN-slug.mjs`; ran static-band modules before the unchanged legacy chain and all other bands after it; documented the module contract, ordering bands, idempotence rule, and CCR-EL-091 process/spec updates.
- Acceptance: the zero-module `pnpm check` path exits 0 and adds `check-steps: 0 modules`; a temporary `99-scratch.mjs` returning 1 ran after the legacy chain and made `pnpm check` exit 1, then was deleted; the final clean-branch `pnpm check` exits 0.
- Evidence: implementation commit `4840f52`; final `pnpm check` passed 45 test files / 244 tests; `check-registries` reports 5 registries OK, `check-links` reports 83 active links OK, `check-ccr` reports 91 registered and 91 cited; `git diff --check` and the declared-touch scope check pass.
- Deviations: none.
- Open: `scripts/check-plan.mjs` is introduced by downstream task T-M0-12, so that future gate is not applicable to this task's branch.
- Next: reviewer validates the discovery contract, ordering split, scratch failure propagation, and CCR/spec entries; implementer must not self-review or merge.

### 2026-09-26T07:26Z · codex-r · review → approved

- Did: independently reviewed the branch diff and modular runner contract. Confirmed strict two-digit filenames and documented bands, deterministic numeric/filename ordering, static-band execution before the unchanged legacy chain, later-band execution after it, async `run()` support, failure propagation, normative EL-PROC-02 update, CCR-EL-091 master history, and declared-touch scope.
- Acceptance: fresh review worktree zero-module `pnpm check` → exit 0 with `check-steps: 0 modules` and 45 test files / 244 tests passed; temporary `scripts/check-steps/99-scratch.mjs` returning 1 was discovered after the legacy chain and made `pnpm check` exit 1, then was deleted; `node spec/scripts/check-registries.mjs` → 5 registries OK; `node spec/scripts/check-links.mjs` → 83 active links OK; `node spec/scripts/check-ccr.mjs` → 91 registered / 91 cited; `git diff --check main...HEAD` → exit 0.
- Evidence: reviewed implementation commit `4840f527d17bd819c83730f60b0dd584eec470b2`; observed `> check-step 99-scratch.mjs: review scratch failure` followed by lifecycle exit 1; scratch file absent after the test.
- Deviations: none.
- Open: none.
- Next: rebase onto current `main`, rerun the clean zero-module full check, fast-forward merge under the main mutex, then close the task and tracker records.
