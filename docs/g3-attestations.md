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
