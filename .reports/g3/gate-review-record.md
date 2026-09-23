# Gate G3 Review Record — Production Pilot (qadi authorization decision engine)

> packVersion: g3-pack/0 · generated 2026-09-23T20:09:24.265Z

## Result

- Mechanical criteria: **9/9 mechanical criteria PASS** (§93.1–93.9)
- Human slots open: 93-10-client-stakeholders-understand, 93-11-commercial-willingness-tested, 93-12-productization-decision (§93.10–93.12)
- The pilot is MECHANICALLY-READY. It is not CLOSED until the three human slots are attested on this record.

## Evidence index

| Criterion | Status | Evidence |
| --- | --- | --- |
| 93-1-real-workflow-verified | PASS | .reports/g3/el-check-*.json (3 pilot units, gate pass) + differential-run.txt (3/3) — the qadi decision engine: label lattice, fail-closed defaults, combining algorithms |
| 93-2-invariants-identified-independently | PASS | docs/pilot-charter-qadi.md — the register is qadi's own specification (qadi/spec/invariants.md), authored independently of the tool team; §93.2 satisfied by provenance |
| 93-3-specs-traceable-to-requirements | PASS | .reports/data/traceability.json — URS->BDD->spec links; check-registries gate leg (bidirectional) |
| 93-4-proofs-reproducible-in-ci | PASS | .github/workflows/check.yml — the full gate (all DoD legs incl. per-app proof checks) runs in CI; local gate exit 0 at pack time |
| 93-5-maintenance-measured | PASS | .reports/g3/maintenance-dashboard.json — 3 timed breakage-and-repair events (Inhabited emitter gap 8 min; E024 stale sample 1 min; CCR backfill 2 min), MTTR 2.8125 min; >=3 required |
| 93-6-ci-impact-measured | PASS | kpis.json KPI-CI entries + gate wall-time recorded per merge (pnpm check ~6s local; CI workflow timing on push) |
| 93-7-dora-guardrails-measured | PASS | .reports/g3/maintenance-dashboard.json — 16 events, 2 zero-breakage refactor survivals, change fail rate tracked via breakage events |
| 93-8-verification-cost-measured | PASS | .reports/data/effort-ledger.json — per-proof iterations (the instrumentation unit); cost-per-invariant computed from the ledger at KPI refresh |
| 93-9-strength-over-testing-case | PASS | proof/Proof/LabelLattice.lean — scalar_defect_allows_incomparable (AXIOM-FREE): the scalar implementation ALLOWS the exact pair the lattice DENIES, on an input no comparable-pair test reaches (§93.9); the differential harness kills its named mutation — strength demonstrated twice |
| 93-10-client-stakeholders-understand | PENDING-HUMAN | el-check-*.json + .reports/g3/ verification reports are walkthrough-ready; the business-owner walkthrough attestation is a human step (charter §7 signatures) — open |
| 93-11-commercial-willingness-tested | PENDING-HUMAN | commercial validation is a human/commercial step (DP-P11); cost data (93-8) attached for the conversation — open |
| 93-12-productization-decision | PENDING-DECISION | the decision is informed by THIS pack (criteria 93-1..93-9 mechanically PASS); §93.12 requires the decision be made on the data — the slot is the stakeholder's, recorded here as open |

## Proof scope (DP-P04, complete)

- Register: 5/5 invariants PROVEN (INV-QD-015 critical; INV-QD-007 critical; INV-QD-006, INV-QD-016, INV-QD-017 high) — 100% coverage (criterion: >=80%)
- Theorems: 46 across 7 units, 46 PROVEN sorry-free
- Strength case: scalar_defect_allows_incomparable (axiom-free) + mutation-verified differential harness

## Open human slots

1. **93-10 walkthrough attestation** — business owner walks .reports/g3/ verification reports (el-check per unit); signs here.
2. **93-11 willingness to pay** — commercial conversation with the cost data (93-8); outcome recorded here.
3. **93-12 productization decision** — stakeholder decision on the data; recorded here with rationale.
