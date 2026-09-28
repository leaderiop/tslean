---
id: T-P0-14
title: "Corpus TSIR goldens and the parity report"
phase: P0
lane: front
status: review
owner: omp-lean-p1-04
claimed_at: 2026-09-28T00:56:53Z
size: M
priority: normal
depends_on: [T-P0-12, T-P0-09, T-P0-19]
human_gate: null
touches:
  - "fixtures/golden/tsir/**"
  - "scripts/gen-tsir-goldens.mjs"
  - ".plan/reports/P0-parity.md"
  - "fixtures/README.md"
  - "scripts/check-steps/72-tsir-goldens.mjs"
kpis: [TSL-C1, TSL-S6]
adrs: [ADR-EL-001]
evidence: []
---

# T-P0-14 — Corpus TSIR goldens and the parity report

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-12](T-P0-12-cli-extract.md), [T-P0-09](T-P0-09-lower-generators.md), [T-P0-19](T-P0-19-monomorphization.md)
> **Unblocks:** [T-P0-EXIT](T-P0-EXIT-p0-exit.md), [T-P0-17](T-P0-17-ts-canary.md), [T-P2-09](../../P2-translator/tasks/T-P2-09-corpus-lean.md), [T-P0-22](T-P0-22-p0-normative.md)

## Goal

Every `fixtures/apps/*.ts` has a TSIR golden (or a documented refusal), a gate checks that regenerated goldens are byte-identical, and `reports/P0-parity.md` lists, per fixture: legacy result, new result, and for every regression a justification category.

## Why

Parity is the strangler-fig safety net (ARCHITECTURE §5). A regression is acceptable only with a justification: ill-typed input, the unsound Nat semantics, or a construct deliberately deferred (R-8).

## Read first

- [ARCHITECTURE §5](../../../ARCHITECTURE.md)
- `.reports/data/extraction-dashboard.json` (legacy per-fixture status)

## Deliverables

- `scripts/gen-tsir-goldens.mjs` (`--check` mode for the gate)
- goldens under `fixtures/golden/tsir/`
- a check-step module (`--check`)
- `reports/P0-parity.md` with a table and a justification legend
- fixtures README provenance rows for the golden directory

## Instructions

1. Regressions (legacy accepted, new refuses) each get one of: `ill-typed`, `nat-semantics`, `deferred:<task-id>`, `bug:<task-id>`. A `bug` must have a follow-up task created.
2. TSIR goldens exclude **advisory** diagnostics, which depend on the local TypeScript patch (review I4).

## Acceptance criteria

- [ ] `node scripts/gen-tsir-goldens.mjs --check` exits 0 inside `pnpm check`
- [ ] `reports/P0-parity.md` has no regression without a justification
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't 'fix' parity by adding fixture-specific code to the front-end. That re-creates idioms (ADR-EL-001).

## Out of scope

- Lean translation (P2)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T03:00Z · omp-lean-p1-04 · in-progress → review
- Did: `scripts/gen-tsir-goldens.mjs` — generates one canonical TSIR JSON per `fixtures/apps` module (write.ts's `apps__<name>.tsir.json` pattern) plus `manifest.json` (goldenVersion tsir-goldens/1, per-module list, per-declaration refused outcomes with codes, ERROR-category diagnostics only — advisory diagnostics excluded per review I4 — and the program contentHash); `--check` recomputes in memory and byte-compares against the committed goldens (missing/stale/orphan detection, writes nothing); `--report` prints the parity markdown table. 48 goldens committed under `fixtures/golden/tsir/` (47 modules + manifest). `scripts/check-steps/72-tsir-goldens.mjs` — the gate (merge-gate 27). `.plan/reports/P0-parity.md` — strangler-fig parity ledger: justification legend (ill-typed / nat-semantics / deferred:<task-id> / bug:<task-id>), dashboard reconciliation (32+36 snapshot vs current 47 apps modules — newer fixtures born after the snapshot), per-fixture table (all 47 legacy-accepted; refusals justified `deferred:T-P0-21` — the v0 construct boundary governed by the construct-coverage register; 0 `bug:` rows; 0 `ill-typed`/`nat-semantics` rows), totals. `fixtures/README.md` 1.21 — layout row + provenance row for `golden/tsir/**`. `spec/process/definitions-of-done.md` 1.92 — merge-gate row 27 + planned reservations re-pointed (27–32 → 28–33).
- Acceptance: `node scripts/gen-tsir-goldens.mjs --check` → exit 0 ("48 goldens byte-identical") inside `pnpm check` (check-step 72 in the executed chain); `.plan/reports/P0-parity.md` has no regression without a justification (127 refused declarations, all `deferred:T-P0-21`, none `bug:`); cross-process determinism verified (generation and --check ran as separate processes, byte-identical); `pnpm check` → exit 0 (27 merge-gate rows / 14 check-step modules agree; planned reservations 6; all Lean + axiom gates green); `node scripts/check-plan.mjs` → exit 0.
- Evidence: branch `tsl/T-P0-14-goldens-parity`; goldens + manifest committed; parity ledger at `.plan/reports/P0-parity.md`.
- Deviations: the dashboard is aggregate-only (no per-fixture rows), so the parity table's legacy column is derived from directory semantics (apps = accepted, negative = refused) cross-checked against the dashboard's aggregate counts, with the reconciliation stated in the report. The `deferred:T-P0-21` justification is uniform across refusal codes because T-P0-21's construct-coverage register (EL-COMP-016) is the governing per-construct decision record; finer-grained deferral task ids can be attached per-code as the roadmap advances.
- Open: none for this task. T-P0-EXIT, T-P0-17, T-P2-09, T-P0-22 unblocked.
- Next: P0-EXIT can cite TSL-C1 (goldens committed, freshness gate live) and TSL-S6 (parity ledger, 0 unjustified regressions).
