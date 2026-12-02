---
id: T-P2-66
title: "Step 65 PR mode as a diff-scoped early warning in CI: enumerator overlap selection plus killedBy-relied tests, run through the seeded primitive (TSL_MUTATION=pr, DoD merge-gate 45)"
phase: P2
lane: process
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P2-16, T-P2-63, T-P2-64, T-P2-65, T-P2-94, T-P2-96, T-P2-97]
human_gate: null
touches:
  - ".github/workflows/check.yml"
  - "scripts/check-steps/65-mutation.mjs"
  - "stryker.config.gate.mjs"
  - "tests/mutation-gate.test.ts"
  - "tests/fixtures/mutation-pr/**"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-66 — Enforce the Stryker score gate per PR in CI

> **Status:** `todo` · **Size:** S · **Lane:** process · **Priority:** normal
> **Re-scoped 2026-12-02** by the owner-delegated agent panel (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md): PR mode is an early warning, not the claim. **§7 exception (a):** the diff touches `scripts/**`, so this is a solo merge with the implementer's one full check.
> **Found by:** the review of T-P2-16 (wf21-rev-T-P2-16, 2026-12-01, finding 1), filed by wf21-impl-T-P2-16.

## Goal

On every pull request, CI runs step 65 in PR mode (`TSL_MUTATION=pr`) as a **diff-scoped early warning**: it selects every mutant (T-P2-94 enumeration at the PR head) whose location **overlaps** a changed hunk, enclosing nodes included, plus the mutants that the latest attestation's `killedBy` assigns to tests, test support, fixtures or vitest setup the PR changes or removes; it executes them through the T-P2-96 seeded primitive at full scope, and fails on a new survivor. `file:start-end` ranges are never used.

## Why

T-P2-16 landed the mechanics (DoD merge-gate 45), but nothing runs the score per PR. D-15: the package claim is an attestation (T-P2-101); between attestations, PR mode warns early. Its selection must not repeat the cut-spanning flaw: Stryker's `locationIncluded` keeps only mutants entirely inside a range, so `file:start-end` hunks miss the enclosing `if`, block or function body. It must also trigger on test, support, fixture and config paths: today the `SOURCE` regex at `stryker.config.gate.mjs:58` is `src`-only, so a PR that weakens a test is never measured.

## Read first

- D-15 Decision 4 and 11; `scripts/check-steps/65-mutation.mjs`, `stryker.config.mjs`, `stryker.config.gate.mjs` (`SOURCE`, `mutatedByPackage`); `scripts/mutation-enumerate.mjs` (`overlapping`, T-P2-94); `scripts/mutation-ledger.mjs` (seeded primitive, attestation reader, T-P2-96); `scripts/mutation-incremental.mjs` (T-P2-97).
- DoD merge-gate row 45 and the Planned-gates row in `spec/process/definitions-of-done.md`.

## Instructions

1. Selection: (a) enumerate at the PR head; select every mutant whose `[start, end]` overlaps a changed hunk of a measured package's `src`; (b) from the latest attestation on the ledger, add every mutant whose `killedBy` includes a test in a changed or removed test, support, fixture or vitest-setup file.
2. Execution: through the seeded primitive at full scope, seeded with every non-selected mutant forced to re-run-or-reuse under the T-P2-97 exactness rule; if no valid seed exists, a cold full-scope run restricted to the selected set by the seeded mechanism.
3. Trigger on test, support, fixture and config paths as well as `src`. A change to a workspace dependency's `src` marks every dependent's attestation stale (report it; T-P2-108 enforces staleness).
4. CI: a job on `pull_request` with `fetch-depth: 0`, `TSL_MUTATION=pr`, `TSL_MUTATION_BASE=origin/${{ github.base_ref }}`; `pnpm check` itself stays consistency-only. Measure the runtime on a few recent PR diffs under the §14 load guard and record it.
5. Label it an early warning everywhere it is described: update DoD row 45 and the Planned-gates row with a CCR ("≥ 80 attested at `<sha>`; PRs since gated diff-scoped (early warning)"), and the 65-mutation.mjs header.

## Acceptance criteria

- [ ] tests show a test-only PR (a changed test file) selects mutants — `npx vitest run tests/mutation-gate.test.ts`
- [ ] tests show a one-line change inside an `if` body selects the enclosing `if`/block mutants
- [ ] tests show no `file:start-end` range is passed to Stryker, and a workspace-dependency `src` change marks dependents stale
- [ ] a CI job runs the step with `TSL_MUTATION=pr` on `pull_request` (cite the workflow lines)
- [ ] the DoD row 45 and the Planned-gates row describe PR mode as an early warning, with a CCR; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [ ] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's)

## Out of scope

- The attestation, the runner and staleness enforcement (T-P2-96, T-P2-101, T-P2-108).
- The nightly CI job (T-P4-08, now a runner liveness check only).
- Raising the scores (T-P2-63/64/69).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · wf21-impl-T-P2-16 · created
- Filed per PROTOCOL §6 step 5 from T-P2-16 review finding 1 (the per-PR score enforcement the spec claimed did not exist). Whether T-P2-EXIT depends on it is left to the orchestrator.

### 2026-12-02 · orchestrator · re-scoped (agent panel)
- Decision: owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record D-15. Step 65 PR mode selects every enumerated mutant (T-P2-94 at the PR head) overlapping a changed hunk, enclosing nodes included, plus the mutants the latest attestation's `killedBy` assigns to changed or removed tests, support, fixtures or vitest setup; it executes them through the seeded primitive at full scope; `file:start-end` ranges are never used; it triggers on test, support, fixture and config paths as well as `src` (the `SOURCE` regex at `stryker.config.gate.mjs:58` is `src`-only today); a workspace-dependency `src` change marks dependents' attestations stale. Labelled an early warning.
- depends_on += T-P2-94, T-P2-96, T-P2-97; touches += `scripts/check-steps/65-mutation.mjs`, `stryker.config.gate.mjs`, `tests/mutation-gate.test.ts`, `tests/fixtures/mutation-pr/**`; size S → M; now a §7 exception (a) solo merge.
