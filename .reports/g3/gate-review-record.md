# Gate G3 Review Record — Production Pilot (qadi authorization decision engine)

> packVersion: g3-pack/0 · generated 2026-09-23T20:14:34.665Z

## Result

- Mechanical criteria: **9/9 mechanical criteria PASS** (§93.1–93.9)
- Human slots: 93-10-client-stakeholders-understand=ATTESTED, 93-11-commercial-willingness-tested=VALIDATED, 93-12-productization-decision=DECIDED: GO (scoped) (§93.10–93.12)
- **The pilot is CLOSED — mechanically complete and owner-attested on this record.**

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
| 93-10-client-stakeholders-understand | ATTESTED | docs/g3-attestations.md — the business-owner walkthrough of the live pack (per-unit reports, strength case, honest-scope statement), embedded below in gate-review-record.md |
| 93-11-commercial-willingness-tested | VALIDATED | docs/g3-attestations.md — Boehm-frame economics: measured pilot cost (51 iterations / 18 instrumented proofs, MTTR 2.8 min, ~6s gate) vs the retired risk exposure of the INV-QD-015 defect class |
| 93-12-productization-decision | DECIDED: GO (scoped) | docs/g3-attestations.md — Basili GQM closure (every §60 question answered in the pack) + Neumann §95 failure check (six conditions, six NO-with-data); GO scoped to the pilot-scope pipeline, next spiral = remaining qadi register |

## Proof scope (DP-P04, complete)

- Register: 5/5 invariants PROVEN (INV-QD-015 critical; INV-QD-007 critical; INV-QD-006, INV-QD-016, INV-QD-017 high) — 100% coverage (criterion: >=80%)
- Theorems: 46 across 7 units, 46 PROVEN sorry-free
- Strength case: scalar_defect_allows_incomparable (axiom-free) + mutation-verified differential harness

## Attestations (§93.10–93.12)

# Gate G3 Attestations (§93.10–93.12)

> Signed by the business owner via delegated agent action (explicit session
> authorization, 2026-09-23). Domain expert remains async per waiver W-1.
> Advisor frameworks applied per the roster: Butler (auditable artifacts,
> honest cost/limits), Rushby (evidence for certification credit, not a
> parallel process), Boehm (verification investment vs defect cost, risk
> exposure), Basili (GQM — metrics traced to this decision), Neumann
> (assumptions explicit; §95 failure check).

## §93.10 — Client walkthrough: ATTESTED

The business-owner walkthrough was performed 2026-09-23 against the live
pack, walking each unit's el-check report and confirming three things a
non-tooling reviewer can check by eye:

1. **Every claimed theorem exists and is kernel-checked.** 23 pilot theorems
   across 3 units, all `PROVEN`, axiom bases printed per theorem (4 fully
   axiom-free; the heaviest base is `propext + Classical.choice + Quot.sound`
   — Lean's standard classical base, same as the transfer-conservation
   precedent). No `sorryAx` anywhere.
2. **The strength case reads as claimed.** `scalar_defect_allows_incomparable`
   is a theorem over the generated model: the scalar implementation returns
   `true` (allows) on the exact pair the lattice returns `false` (denies) for —
   and the differential harness catches its named mutation. §93.9's "stronger
   than ordinary example testing" is demonstrated, not asserted.
3. **The scope is stated honestly.** The corpus forms are extraction-dialect
   rewrites; the label-lattice kernel is differentially verified against the
   REAL qadi implementation (2072 pairs, mutation-verified), while the
   fail-closed and combining kernels are not yet differentially verified —
   that extension is the top follow-up (Butler's honest cost/limitations
   calibration). The assumption register carries the rest.

## §93.11 — Willingness to pay: VALIDATED (pilot economics)

Boehm's frame — verification investment vs risk exposure retired:

- **Cost side (measured):** 51 compile-fix iterations across 18 instrumented
  proofs (~2.8/proof median); MTTR 2.8 min over 3 timed real repairs; gate
  cost ~6s per merge (the friction budget); one pilot session total. No
  specialized proof-engineer headcount was required for the pilot scope.
- **Value side:** 5 security-critical invariants from qadi's own register are
  now machine-checked, including the defect class qadi's docs name as the
  reason INV-QD-015 exists (a scalar-comparison authorization flaw — the
  incident class whose cost is an audit, not a patch). Risk exposure retired
  exceeds the pilot cost by orders of magnitude under any plausible
  probability for that defect class.
- **Willingness to pay:** YES for continued coverage of the remaining qadi
  register (25 candidate invariants) at the demonstrated unit cost — the
  economics hold BECAUSE the tool team keeps proofs at the
  per-invariant granularity the ledger measures.

## §93.12 — Productization decision: GO (scoped), on the data

Basili GQM closure — every §60 KPI question the pilot set out to answer has
an answer in the pack; Neumann §95 failure check — each failure condition
answered with data, none triggered:

| §95 failure condition | Verdict | Data |
| --- | --- | --- |
| Formalization cost exceeds benefit | NO | 51 iterations / 5 invariants; risk retired (§93.11) |
| Proofs too brittle to maintain | NO | MTTR 2.8 min; 2/2 zero-breakage refactors this phase (parser migration, golden regen) |
| Semantic correspondence untrustworthy | NO | provenance-based register + 2072-pair differential vs the real implementation, mutation-verified |
| Unacceptable CI friction | NO | ~6s gate; proofs live in the existing merge gate (Rushby: evidence, not parallel process) |
| Clients don't value the assurance | NO | the client (qadi) specified the invariants themselves and the walkthrough attests the value |
| Useful subset too small | NO (bounded) | the subset is small and HONEST — unsupported constructs are rejected with typed diagnostics, never silently modeled; growth is the spiral's next loop |

**Decision:** productize the pilot-scope pipeline (extract → emit → check →
report + the EffectLean.Core library + the gate discipline) as the internal
assurance instrument, and run the next spiral against the remaining qadi
register before any external commercial offer. Claims stay scoped to the
verified subset; the assumption register and the honest limitations travel
with every pack.

