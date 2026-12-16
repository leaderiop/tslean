---
id: T-P2-EXIT
title: "P2 exit: gates, proof-port report, ADRs Accepted"
phase: P2
lane: translate
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P2-11a, T-P2-11b, T-P2-11c, T-P2-11d, T-P2-11e, T-P2-11f, T-P2-11g, T-P2-11h, T-P2-11i, T-P2-11j, T-P2-11k, T-P2-11l, T-P2-11m, T-P2-12, T-P2-18, T-P2-19, T-P2-21, T-P2-14, T-P2-16, T-P2-17, T-P0-32, T-P0-33, T-P0-34, T-P0-35, T-P0-37, T-P1-21, T-P0-EXIT, T-P1-EXIT, T-P0-46, T-P2-25, T-P0-45, T-P2-23, T-P2-31, T-P2-24, T-P2-27, T-P2-28, T-P2-32, T-P2-50, T-P2-56, T-BUG-04, T-P2-61, T-P2-63, T-P2-64, T-P2-65, T-P2-68, T-P2-69, T-P2-70, T-P2-71, T-P2-72, T-P2-73, T-P2-74, T-P2-75, T-P2-76, T-P2-83, T-P2-84, T-P2-85, T-P2-86, T-P2-87, T-P2-88, T-P2-89, T-P2-90, T-P2-91, T-P2-92, T-P2-100, T-P2-107, T-P2-108, T-P2-119, T-P2-154, T-P2-155, T-P2-162]
human_gate: null
touches:
  - ".plan/reports/P2-exit.md"
  - ".plan/reports/P2-proof-port/README.md"
  - "spec/decisions/010-*.md"
  - "spec/decisions/013-*.md"
  - "spec/decisions/index.yaml"
  - "spec/README.md"
kpis: [TSL-S2, TSL-M2, TSL-E2, TSL-C1, TSL-M1]
adrs: [ADR-EL-010, ADR-EL-013]
evidence: []
---

# T-P2-EXIT — P2 exit: gates, proof-port report, ADRs Accepted

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-11a](T-P2-11a-proof-port-a.md), [T-P2-11b](T-P2-11b-proof-port-b.md), [T-P2-11c](T-P2-11c-proof-port-c.md), [T-P2-11d](T-P2-11d-proof-port-d.md), [T-P2-11e](T-P2-11e-proof-port-e.md), [T-P2-11f](T-P2-11f-proof-port-f.md), [T-P2-11g](T-P2-11g-proof-port-g.md), [T-P2-11h](T-P2-11h-proof-port-h.md), [T-P2-11i](T-P2-11i-proof-port-i.md), [T-P2-11j](T-P2-11j-proof-port-j.md), [T-P2-11k](T-P2-11k-proof-port-k.md), [T-P2-11l](T-P2-11l-proof-port-l.md), [T-P2-11m](T-P2-11m-proof-port-m.md), [T-P2-12](T-P2-12-census-e2e-bdd.md), [T-P2-14](T-P2-14-lean-determinism.md), [T-P2-16](T-P2-16-mutation-gate.md), [T-P2-17](T-P2-17-p217-normative.md), [T-P2-18](T-P2-18-math-namespace-callees.md), [T-P2-19](T-P2-19-proof-port-e-rerun.md), [T-P2-21](T-P2-21-proof-port-security-label-join.md), [T-P0-32](../../P0-front-end/tasks/T-P0-32-permission-provenance-visit.md), [T-P0-33](../../P0-front-end/tasks/T-P0-33-throws-complete-walk.md), [T-P0-34](../../P0-front-end/tasks/T-P0-34-capture-read-after-write.md), [T-P0-35](../../P0-front-end/tasks/T-P0-35-strict-equality-option-operands.md), [T-P0-EXIT](../../P0-front-end/tasks/T-P0-EXIT-p0-exit.md), [T-P1-EXIT](../../P1-lean-core/tasks/T-P1-EXIT-p1-exit.md), [T-P0-46](../../P0-front-end/tasks/T-P0-46-unknown-passthrough-params.md), [T-P2-25](T-P2-25-record-unknown-widening-model.md), [T-P0-45](../../P0-front-end/tasks/T-P0-45-inspected-unknown-values.md), [T-P2-23](T-P2-23-proof-port-gh-rerun.md), [T-P2-31](T-P2-31-local-builder-rebinding.md), [T-P2-24](T-P2-24-proof-port-iterative-role-names.md), [T-P2-27](T-P2-27-proof-port-permission-provenance.md), [T-P2-28](T-P2-28-proof-port-field-path-project.md)
> **Decision:** [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md) (2026-12-14) narrows the mutation binding for front: tsir, translate and front-core attestations plus a 100 % front refusal-guard census; front-rest advisory; coalescible exits.
> **Unblocks:** [T-P3-EXIT](../../P3-ownership/tasks/T-P3-EXIT-p3-exit.md), [T-P4-EXIT](../../P4-drt/tasks/T-P4-EXIT-p4-exit.md), [T-PS-EXIT](../../PS-smt/tasks/T-PS-EXIT-ps-exit.md), [T-P7-01](../../P7-cutover/tasks/T-P7-01-cutover-readiness.md)

## Goal

P2 gates pass (TSL-S2 = 0, TSL-M2 = 0 %, TSL-E2 = 100 %, corpus + proofs build, non-Effect port complete), and ADR-EL-010 and ADR-EL-013 are Accepted.

## Why

PROTOCOL §13.

## Read first

- [KPI-GATES › P2 exit](../../../KPI-GATES.md)

## Deliverables

- `reports/P2-exit.md`
- a consolidated `reports/P2-proof-port.md`
- ADR flips + a CCR row

## Instructions

1. The divergence table (TSL-S2): list every known divergence class from `.research` (Nat saturation, code-point order, fractional inputs…) and show each is closed in the new pipeline (grid test, test name).
2. Mutation gate (DoD merge-gate 45; re-scoped 2026-12-02 by the owner-delegated agent panel, wf_50afc3f3-c64, record D-15; narrowed for front 2026-12-14 by D-16): cite audit-profile attestations of **tsir, translate and front-core** (front scoped to `.plan/mutation-scope.json#front-core` per D-16) plus a **100 % front refusal-guard census record** (KPI-GATES P2 row 11, T-P2-155), from the `mutation-ledger` branch whose package input hash **equals the exit commit's**. Under the frozen-input procedure, the exit commit is an attested commit plus plan-only commits. The T-P2-108 check step verifies this mechanically against the ledger. If the T-P2-99/T-P2-102 projection showed the audit cycle cannot fit the staleness bound, this binding waits on the owner's answer to H-16. The exit report states each score as "≥ 80 attested at `<sha>` (`<date>`)", never a bare "≥ 80 on main". The exit report cites front-rest as advisory ("front-rest: N at `<sha>` (advisory, D-16)", or "not measured").
3. The exit may be coalesced with T-P3-EXIT, T-PS-EXIT and T-P4-EXIT at one attested commit when those are otherwise ready (D-16 decision 4).

## Acceptance criteria

- [ ] every hard P2 row ✅
- [ ] audit-profile attestations ≥ 80 of tsir, translate and front-core (scoped per D-16), plus a 100 % front refusal-guard census record, all at input hashes equal to the exit commit's (an attested commit plus plan-only commits), verified from the ledger — `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 67-mutation-policy` (T-P2-108) exits 0 at the exit commit
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- The legacy pipeline is still live. Its known gaps stay declared (T-M0-06) until P7.

## Out of scope

- P3+

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-10-05T03:00Z · impl-trk-01 · todo → todo
- Did: appended `T-BUG-04` to `depends_on` (cross-root edge, D-01 §3 "Phase-exit edges"; delivered by T-TRK-01): ADR acceptance waits for the bug fixes that bring the code into line (T2). Plan-maintenance edit, not a claim; no other change.
- Acceptance: `node scripts/check-plan.mjs` → exit 0 (no cycle, every edge resolves across roots)
- Deviations: none
- Open: none
- Next: this task is not eligible until the new dependencies are `done`.

### 2026-12-02 · orchestrator · re-scoped (agent panel)
- Decision: owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record D-15. The exit requires audit-profile attestations of tsir, front and translate whose package input hash equals the exit commit's (an attested commit plus plan-only commits), verified from the ledger by the T-P2-108 check step. Instruction 2 and an acceptance line added.
- depends_on += T-P2-100 (audit profile), T-P2-107 (audit of done areas and its follow-ups), T-P2-108 (the enforcing check step; it depends on T-P2-96, T-P2-99, T-P2-101, T-P2-102). T-P2-64 and T-P2-69 were already listed. Fallback if the projection does not fit: owner gate H-16 (Open).

### 2026-12-14 · orchestrator · todo → todo (rescoped, D-16)
- Decision log: [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md) (owner-delegated panel, 2026-12-14). Instruction 2 and the mutation acceptance line now bind tsir, translate and front-core (scoped) plus the 100 % refusal-guard census (KPI-GATES P2 row 11); front-rest is cited advisory; instruction 3 allows coalescing with T-P3-EXIT, T-PS-EXIT and T-P4-EXIT at one attested commit. T-P2-154 and T-P2-155 added to depends_on. The exit binding takes effect only after T-P2-154 lands.

### 2026-12-16 · orchestrator (plan-editor-d20) · note (D-20; binding unchanged)
- [D-20](../../../../.tasks/decisions/D-20-front-core-cost-calibration.md) (owner-delegated agent panel, 2026-12-16) changes no exit binding: tsir, translate and front-core attestations ≥ 80 strict plus the 100 % census at the exit commit (D-16). Cost estimates updated to the calibrated figures: the remaining front-core area surveys about 125 to 430 worker-h depending on levers; one front-core attestation per coalesced exit set about 120 to 340 worker-h; whole path to the first front-core attestation about 1 to 2 weeks at today's load and concurrency 2, or about 4 to 7 days with T-P2-159, T-P2-160 and load headroom.

### 2026-12-16 · wf89-impl-T-P2-155 · depends_on + T-P2-162
- The front refusal-guard census record (100 %) and its kills moved from T-P2-155 to [T-P2-162](T-P2-162-front-guard-census-record.md) (T-P2-155 reviewer F4); this task now depends on it.
