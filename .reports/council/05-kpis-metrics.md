# 05 — KPI & Metrics Framework (Enforcement Model)

> **Document ID:** CL-KPI-05 · **Version:** 0.2-baseline · **Date:** 2026-09-22 · **Status:** Baseline (post GXP-FI-02 inspection; records in .reports/review/)

## Contributors

| Persona | Rationale for this artifact |
| --- | --- |
| [@.agents/092-ricky-w-butler.md] | Owns the three distinct coverage KPIs (§59) and the ALCOA+ evidence-completeness gate — certification-grade coverage discipline, never conflated. |
| [@.agents/026-john-harrison.md] | Owns the TCB/axiom-audit gate — proof value judged by trusted-base discipline (small, audited kernel), not proof counts. |
| [@.agents/073-byron-cook.md] | Owns the CI proof-check wall-time budget and obligation auto-discharge KPI — automation must scale inside CI, never bottleneck it (§34, §41, §50). |
| [@.agents/033-anne-baanen.md] | Owns proof-churn, cache-hit and extraction-success KPIs — generated-proof maintainability is a measured property (LB-006, §52). |
| [@.agents/095-w-edwards-deming.md] | Owns the SPC method (u-chart/p-chart) and the anti-gaming guard column — measure the process, separate common from special cause, stop tampering. |
| [@.agents/096-victor-r-basili.md] | Owns the GQM derivation and the experience-factory review loop — every metric must trace to a decision it informs. |
| [@.agents/097-barry-w-boehm.md] | Owns cost-per-verified-invariant, ROI and commercial-signal KPIs — the program's value case is risk-adjusted economics (§60.5, §64–65, §94). |
| [@.agents/100-watts-s-humphrey.md] | Owns proof-maintenance cost and the five DORA guardrails — contemporaneous per-engineer measurement precedes any target (§60.4, §60.6). |

---

## 1. Purpose and enforcement posture

This artifact is the **enforcement layer** of the Effect Lean program. The program runs under GxP discipline
(GAMP 5-style validation lifecycle, ALCOA+ evidence, full traceability URS→FR→DS→BDD→KPI→Evidence) with BDD
(Gherkin living documentation) as the executable specification layer. KPIs are what make that discipline
non-optional: a KPI that is measured but not enforced is decoration, and decoration is how verification
programs decay into theater [@.agents/095-w-edwards-deming.md].

Two enforcement planes:

1. **CI merge gates (KPI-C\*)** — evaluated on every pull request; any `FAIL` blocks merge. Fail-closed:
   missing measurement data is a `FAIL`, never a pass.
2. **Phase-exit quality gates (KPI-G\*)** — evaluated at phase exits as defined by the Development Plan's
   DP-gated exits (integration cross-links `KPI-G* ↔ DP-*`). Require documented QA sign-off; waivers are
   deviations with CAPA records, archived in the §58 verification report evidence pack.

Everything below is derived through GQM [@.agents/096-victor-r-basili.md], grounded in the PRD sections
§50–§51, §59–§65, §94, §107–§110, and assigned to a named persona who owns both the metric and its
anti-gaming guard.

### Measurement phases

| Phase | Name | Measurement posture |
| --- | --- | --- |
| P0 | Feasibility | Measure only. Only absolute gates active (KPI-19; KPI-20 evidence collection); baseline-pending gates hold at fail-closed PENDING (e.g. KPI-C2's wall-time p95). All other KPIs accumulate baseline data. |
| P1 | MVP | Coverage and extraction gates activate at phase exits. Business instruments (§94) come online. |
| P2 | Production Pilot | Maintenance-cost gate activates; SPC stop-the-line in force for the translator. |
| P3 | V1 | Economics gates/reviews (KPI-06 envelope, KPI-24 ROI review). |

---

## 2. Measurement principles

| # | Principle | Source |
| --- | --- | --- |
| P-1 | **Baselines before targets.** No improvement claim without a measured baseline. Provisional targets are marked and ratified only after ≥ 4 weeks or ≥ 30 data points. | PRD §60; [@.agents/100-watts-s-humphrey.md] |
| P-2 | **Every metric traces to a decision.** GQM or delete. A metric nobody would act on is removed at the quarterly catalog revision. | [@.agents/096-victor-r-basili.md] |
| P-3 | **Measure the process, not the people.** KPI data is used for process capability and design decisions, never for individual performance ratings — fear is the #1 metric-gaming driver. | [@.agents/095-w-edwards-deming.md] |
| P-4 | **No vanity metrics.** Banned as KPIs: number of proofs, number of lemmas, LOC proven, star counts. PRD §61: "the important measure is not number of proofs but evidence produced per verification effort." | PRD §61 |
| P-5 | **Fail-closed evidence (ALCOA+).** Attributable, legible, contemporaneous, original, accurate — plus complete, consistent, enduring, available. A gate without data fails. | GxP discipline; §58 |
| P-6 | **Never conflate coverage kinds.** Invariant coverage (KPI-01), proof coverage (KPI-02) and semantic code coverage (KPI-04) are distinct; 90% proof coverage with low code coverage may be entirely correct (§59). | PRD §59 |
| P-7 | **Guardrails, not optimization targets.** DORA metrics are monitored jointly to detect friction, never optimized individually. | PRD §63 [E14] |

### Measurement review ritual

| Ritual | Cadence | Owner | Output |
| --- | --- | --- | --- |
| Metric review (20 min, metrics not people) | Weekly | 100-humphrey | Anomalies → actions; no retargeting |
| SPC control-chart review | Monthly | 095-deming | Common/special-cause verdicts; stop-the-line decisions |
| Phase-exit quality gate review | Phase exit | QA + 092-butler | Signed gate pack into §58 verification report |
| KPI catalog revision (versioned `kpis.json` bump) | Quarterly | 096-basili | Ratified baselines/targets; metrics deleted or added via GQM |
| Experience-factory packaging | Quarterly | 096-basili | Reusable invariant/proof patterns promoted to `Contracts/` [@.agents/092-ricky-w-butler.md] |

---

## 3. GQM tree

Derived per [@.agents/096-victor-r-basili.md]: Goals (what the program must decide) → Questions (what must
be known to decide) → Metrics (KPI IDs). Every KPI in §4 appears here exactly once as its primary GQM link.

```mermaid
flowchart TB
    G1["G1 — Verify the right things<br/>(risk-based scope decisions, PRD §59)"]
    G2["G2 — Trust the verification<br/>(sound, small trusted base, PRD §55/§59)"]
    G3["G3 — Sustain the toolchain<br/>(cost and CI capacity, PRD §50/§60.4/§60.5)"]
    G4["G4 — Protect delivery<br/>(no unmeasured friction, PRD §60.6/§63)"]
    G5["G5 — Evidence the value<br/>(defects caught, ambiguity exposed, economics, PRD §61/§62/§64)"]

    G1 --> Q11["Q1.1 Are critical invariants formally specified?"]
    G1 --> Q12["Q1.2 Are selected invariants machine-checked?"]
    G1 --> Q13["Q1.3 How much of the selected boundary is modeled?"]
    Q11 --> M1["KPI-01 · KPI-20"]
    Q12 --> M2["KPI-02 · KPI-19"]
    Q13 --> M3["KPI-04"]

    G2 --> Q21["Q2.1 Do gated proofs depend only on approved axioms?"]
    G2 --> Q22["Q2.2 Does the translator defect, and how often?"]
    G2 --> Q23["Q2.3 Is the evidence chain complete per invariant?"]
    Q21 --> M4["KPI-19"]
    Q22 --> M5["KPI-21 · KPI-03"]
    Q23 --> M6["KPI-20"]

    G3 --> Q31["Q3.1 What does proof repair cost, and is it coupled to implementation?"]
    G3 --> Q32["Q3.2 What does one verified invariant cost?"]
    G3 --> Q33["Q3.3 Does automation scale within CI budgets?"]
    Q31 --> M7["KPI-05 · KPI-15"]
    Q32 --> M8["KPI-06"]
    Q33 --> M9["KPI-07 · KPI-17 · KPI-18"]

    G4 --> Q41["Q4.1 Did change lead time regress?"]
    G4 --> Q42["Q4.2 Did release friction appear?"]
    G4 --> Q43["Q4.3 Did operational impact grow?"]
    G4 --> Q44["Q4.4 Did deployment instability grow?"]
    Q41 --> M10["KPI-08"]
    Q42 --> M11["KPI-09"]
    Q43 --> M12["KPI-10"]
    Q44 --> M13["KPI-11 · KPI-12"]
    G4 --> Q45["Q4.5 What developer friction does verification itself add?"]
    Q45 --> M19["KPI-25"]

    G5 --> Q51["Q5.1 What did proof find before production?"]
    G5 --> Q52["Q5.2 Do verified components escape fewer critical defects?"]
    G5 --> Q53["Q5.3 Did formalization expose ambiguous requirements?"]
    G5 --> Q54["Q5.4 Is the program risk-adjusted ROI-positive?"]
    G5 --> Q55["Q5.5 Do clients value it and pay for it?"]
    Q51 --> M14["KPI-13"]
    Q52 --> M15["KPI-14"]
    Q53 --> M16["KPI-16"]
    Q54 --> M17["KPI-06 · KPI-24"]
    Q55 --> M18["KPI-22 · KPI-23"]
```

---

## 4. KPI catalog

Single source of thresholds: `.reports/data/kpis.json` (schema in §8). The table below is the human-readable
rendering; on any divergence the JSON catalog + quarterly revision minutes win.

Gate-scope IDs: `KPI-C*` = CI merge gate, `KPI-G*` = phase-exit quality gate (definitions in §5).

| ID | KPI | GQM | Formula (exact) | Source (CI job → artifact) | Baseline method | Target | Threshold semantics | Owner | Cadence | Anti-gaming guard (Deming/Basili) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| KPI-01 | Critical invariant coverage | G1·Q1.1 | formally specified critical invariants ÷ identified critical invariants (PRD §60.1) | coverage-census: invariant register × `Contracts/` spec index → `coverage.json` | register census at phase start | ≥ 0.80 of selected scope (PRD §60.1) | GATE phase exit [KPI-G1] from P1; WATCH weekly | 092-butler | weekly + phase exit | Denominator frozen at phase start; register changes via change control; a spec counts only if it links URS→BDD scenario |
| KPI-02 | Proof coverage | G1·Q1.2 | machine-checked critical invariants ÷ selected critical invariants (PRD §60.2) | `lean-check` + `axiom-audit` → `proof-coverage.json` | census at phase start | ≥ 0.90 of selected scope (PRD §60.2) | GATE phase exit [KPI-G2] from P1; CI count gate [KPI-C4] per PR | 026-harrison | per PR + phase exit | Only sorryAx-free proofs count (cross-checked by KPI-19); invariant must be in the register — no proof-for-proof's-sake |
| KPI-03 | Extraction success rate | G2·Q2.2 | successful extraction targets ÷ verification targets attempted (PRD §60.3) | `extract` job → `metrics/extract.json` (`extraction.ok` ÷ `extraction.attempted`) | first 4 weeks of P0 | ≥ 0.90 on explicitly supported subset (PRD §60.3) | GATE CI [KPI-C3] on changed targets (denominator ≥ 5, else weekly rollup) from P1 | 033-baanen | per PR + weekly | Skipped targets count as failures; reclassifying a failure as "unsupported construct" requires a §107 catalog entry, else it books as a KPI-21 defect |
| KPI-04 | Semantic code coverage | G1·Q1.3 | source constructs translated into verified model ÷ source constructs inside selected boundary (PRD §59.3) | `extract` AST construct census → `coverage.json` | P0 construct census | baseline-first; +10 pp per quarter | WATCH; MUST NOT be reported without KPI-01/KPI-02 (§59 non-conflation) | 092-butler | weekly | Boundary census frozen per phase; construct taxonomy version-controlled |
| KPI-05 | Proof maintenance cost | G3·Q3.1 | engineer-hours to restore proof after implementation change; report median, p75, p90 (PRD §60.4) | `lean-check` breakage events (obligation provenance) + contemporaneous PSP log [@.agents/100-watts-s-humphrey.md] | P0–P1 continuous baseline | p90 ≤ 2.0 × P0 median (provisional; ratify at P1 exit) | GATE phase exit [KPI-G4] from P2; WATCH monthly | 100-humphrey | per breakage + monthly | Hours from contemporaneous log + CI timer delta, never recall (ALCOA+ contemporaneous); breakage attribution automatic via provenance, not opinion |
| KPI-06 | Cost per verified invariant | G3·Q3.2 | total verification engineering cost (audited timesheet codes) ÷ count of successfully verified critical invariants (PRD §60.5) | timesheet export + `proof-coverage.json` | P0 pilot actuals | ≤ approved envelope set at P1 exit; trend downward | GATE milestone review [KPI-G5] (human review); WATCH monthly | 097-boehm | monthly + milestone | Cost codes audited quarterly; verified count taken from axiom audit, not self-report [@.agents/097-barry-w-boehm.md] |
| KPI-07 | CI proof-check wall time | G3·Q3.3 | p95(`lean-check` wall time) over rolling 20 gated PRs (PRD §50) | CI timer → `metrics/lean-check.json` | first 20 P0 runs, from §50 pilot factors (repo size, obligations, proof complexity, CI workers) | PENDING — no asserted budget; p95 baseline ratified by catalog revision (§50: measured empirically, never asserted) | GATE CI [KPI-C2]; fail-closed PENDING until baseline ratified | 073-cook | per PR | Gated scope cannot be shrunk to pass: `files skipped` counter from §107 is printed in the gate verdict; any skip needs a catalog entry [@.agents/073-byron-cook.md] |
| KPI-08 | Change lead time (DORA-1) | G4·Q4.1 | median(commit → deploy) | `dora-collector` from pipeline events | pre-adoption + P0 | ≤ 1.3 × baseline, sustained 14 d | WATCH; mandatory review at phase exit [KPI-G6] (§60.6: no unmeasured deterioration) | 100-humphrey | weekly | Reported jointly with KPI-09..12 (§63); events from pipeline, never self-report |
| KPI-09 | Deployment frequency (DORA-2) | G4·Q4.2 | deployments ÷ week | `dora-collector` | pre-adoption + P0 | ≥ 0.7 × baseline, sustained 14 d | WATCH [KPI-G6] | 100-humphrey | weekly | Deploy-batching gaming is visible in the chart; deploy = pipeline event only |
| KPI-10 | Failed deployment recovery time (DORA-3) | G4·Q4.3 | median(failed deploy → restoration) | incident system × pipeline events | pre-adoption | ≤ 1.3 × baseline | WATCH [KPI-G6] | 100-humphrey | weekly | Incident classification by on-call against a fixed taxonomy |
| KPI-11 | Change fail rate (DORA-4) | G4·Q4.4 | failed deployments ÷ deployments | pipeline + incident linkage | pre-adoption | ≤ baseline + 5 pp | WATCH [KPI-G6] | 100-humphrey | weekly | Attribution to verified components uses the frozen boundary census (KPI-04 scope), never post-hoc |
| KPI-12 | Deployment rework rate (DORA-5) | G4·Q4.4 | rework deployments ÷ deployments | pipeline rework tags | pre-adoption | ≤ baseline + 5 pp | WATCH [KPI-G6] | 100-humphrey | weekly | Rework reason codes mandatory at deploy time |
| KPI-13 | Proof effectiveness | G5·Q5.1 | attributed findings × 100 ÷ verification engineer-hours (rolling quarter); findings = PRD §61 classes (bug found before production, refactor regression caught, missing authorization rule, invalid state transition, ambiguous requirement exposed) | QA-attributed findings log + timesheets | P0 count-only | PENDING — findings per 100 h; baseline from P0/P1 data, ratified at catalog revision (§61 fixes the finding classes, not a rate) | WATCH (leading indicator) | 026-harrison | monthly | Only §61 finding classes count; attribution by QA reviewer, author self-claims excluded; deduped by triage board |
| KPI-14 | Defect escape (verified components) | G5·Q5.2 | verified components with ≥ 1 escaped critical defect in the release ÷ verified components in release scope (PRD §62) | defect taxonomy × boundary census; escape-rate p-chart (§6.1) | pre-adoption history where it exists (§62) | pilot produces the evidence; NO fixed % reduction claimed (§62) | WATCH; SPC-monitored (escape-rate p-chart); reviewed at phase exits | 095-deming | per release + monthly SPC | Verified-component scope from frozen census; escape classification by independent triage, double-blind |
| KPI-15 | Proof churn | G3·Q3.1 | r1 = proofs modified ÷ production PRs; r2 = proof lines changed ÷ code lines changed (PRD §109) | `diffstat` job over release train → `churn.json` | P0 | r2 ≤ 1.0 steady-state | WATCH; r2 > 1.0 sustained 30 d triggers architecture review; phase-exit review [KPI-G6] | 033-baanen | per release train | Ratios from git analytics on unmodified trees; only extractor-marked deterministic regen diffs excluded (hash-verified) [@.agents/033-anne-baanen.md] |
| KPI-16 | Requirement ambiguity exposure | G5·Q5.3 | count + qualitative log of requirements whose formal specification provoked stakeholder clarification (PRD §110) | spec-review log linked to URS entries | P0 log-only | growing log is a positive signal; no numeric quota | WATCH; reviewed monthly | 096-basili | monthly | No quota (a quota manufactures ambiguity); each entry needs URS link + stakeholder confirmation [@.agents/096-victor-r-basili.md] |
| KPI-17 | Obligation auto-discharge rate | G3·Q3.3 | obligations discharged by the standard tactic battery within per-obligation time budget ÷ total obligations in gated scope (PRD §34, §61) | `lean-check` provenance → battery stats | P0 | baseline + 5 pp per quarter; P2 endpoint PENDING (ratified with the KPI-05 baseline at the P2 exit) | WATCH | 073-cook | weekly | Manual = any hand-written step beyond the battery; battery version pinned (§52 reproducibility) |
| KPI-18 | Incremental cache hit rate | G3·Q3.3 | cache hits ÷ invalidation checks (cache key = source hash + compiler/IR/Lean version + proof env, PRD §51) | `gen-lean` cache stats → `metrics/gen-lean.json` | P0 | provisional ≥ 0.80; ratify at P1 exit | WATCH | 033-baanen | weekly | Weekly double-check build validates no stale hit inflates the rate |
| KPI-19 | TCB / axiom audit | G1·Q1.2, G2·Q2.1 | count of gated invariant proofs whose `#print axioms` contains `sorryAx` or axioms outside the approved set (approved: `propext`, `Classical.choice`, `Quot.sound`; list version-controlled) | `axiom-audit` CI job | absolute — no baseline | = 0, absolute from first commit | GATE CI [KPI-C1] from P0; fail-closed | 026-harrison | per PR | Mechanical scan; any waiver requires a signed TCB deviation record; approved-axiom list changes are change-controlled [@.agents/026-john-harrison.md] |
| KPI-20 | Evidence completeness (ALCOA+) | G2·Q2.3 | gated invariants with complete URS→FR→DS→BDD→KPI→Evidence chain ÷ gated invariants | traceability-matrix job (integration build) → `metrics/traceability.json` | absolute | = 1.00 | GATE phase exit [KPI-G3] from P1 | 092-butler | phase exit | Automated link check; a missing link fails; no waiver without CAPA record |
| KPI-21 | Translator defect rate | G2·Q2.2 | translator defects ÷ extraction batch (batch = 50 extraction targets); defect = wrong IR/Lean emitted, found by proof-failure attribution or differential test | triage board × `extract` provenance; SPC u-chart | P0: ≥ 10 batches to compute limits | u-chart in control (CL ± 3σ) | WATCH; out-of-control signal blocks tool releases [KPI-C5] + stop-the-line | 095-deming | per batch + monthly SPC review | Double-blind defect attribution; control limits recomputed only at phase boundaries; a misclassified "unsupported" reopens the batch (links to KPI-03 guard) |
| KPI-22 | Client value perception | G5·Q5.5 | median stakeholder score on the structured §94 assessment instrument | pilot survey job (administered by non-delivery role; recorded manually, committed as ALCOA+ evidence) | P0 first assessment | PENDING — median score; baseline from pilot assessments (§94 requires an explicit stakeholder assessment, no asserted level) | WATCH; commercial review | 097-boehm | quarterly | Instrument version-controlled; administered by a role without delivery incentives |
| KPI-23 | Willingness to pay | G5·Q5.5 | validated commercial conversations with WTP evidence ÷ target conversations (PRD §94) | commercial log (recorded conversation artifacts) | P0 | evidence per §94 protocol | WATCH; commercial review | 097-boehm | quarterly | Recorded conversation artifacts required; sentiment-only surveys do not count |
| KPI-24 | Program ROI | G5·Q5.4 | (Expected Benefit − Program Cost) ÷ Program Cost; Benefit = risk reduction + avoided rework + avoided incident cost + assurance value; Expected Risk Exposure = P(failure) × impact (PRD §64–65) | finance actuals + assumption register | P0 model, P2 actuals | ≥ 0 at P3 exit review; risk-adjusted | WATCH; mandatory milestone review | 097-boehm | quarterly | Risk exposure computed from client/project data (§64); every assumption in the register with owner + review date |
| KPI-25 | Developer friction (verification-attributable) | G4·Q4.5 | median PR-cycle minutes attributable to verification steps (gate wait + proof repair) per PR, corroborated by a quarterly developer survey | CI PR timing (merge-gates span) + quarterly dev survey → `metrics/friction.json` | P1–P2 continuous baseline | WATCH; no numeric target before the P2 baseline | WATCH; joint friction review [KPI-G6] from P2 | 100-humphrey | monthly + quarterly survey | Minutes from CI timing events, never self-report; survey anonymized and aggregate (P-3) |

Catalog properties: 25 KPIs; 9 gate-enforced (KPI-01, 02, 03, 05, 07, 19, 20 as numeric gates — KPI-05 and KPI-07
fail-closed PENDING until their P0 baselines are ratified — plus KPI-06, 24 as review gates), 16 watch. Threshold
operator semantics: a gate **passes** when `measured <operator> value` (e.g. KPI-01 passes when measured ≥ 0.80).
Non-numeric gate thresholds (baseline placeholders such as KPI-05's "2.0 × P0 median" or KPI-07's un-ratified
p95) are **fail-closed PENDING** until the QA board ratifies a numeric value in a catalog revision — baselines
before targets (§60) [@.agents/100-watts-s-humphrey.md].

---

## 5. Enforcement model

### 5.1 Gate registry

**CI merge gates** — evaluated per PR by `gate-check merge`; any FAIL blocks merge:

| Gate ID | KPI | Mode | Rationale |
| --- | --- | --- | --- |
| KPI-C1 | KPI-19 | numeric (count = 0) | Soundness is absolute; no baseline needed [@.agents/026-john-harrison.md] |
| KPI-C2 | KPI-07 | numeric (p95 wall time); fail-closed PENDING until P0 baseline ratified | "Verification must not create an uncontrolled CI bottleneck" (§50) [@.agents/073-byron-cook.md] |
| KPI-C3 | KPI-03 | numeric on changed targets | Extraction regressions must surface at the commit that caused them |
| KPI-C4 | KPI-02 | count (`metrics/proof-regressions.json` `count` = 0 passes; §7.2) | Proof coverage can only be lost per-commit; cumulative % belongs to phase exits |
| KPI-C5 | KPI-21 | spc-signal (`metrics/spc.json` KPI-21 `signal` = `none` passes; tool releases only) | A translator drifting out of statistical control must not be released (stop-the-line) [@.agents/095-w-edwards-deming.md] |

Gate definitions — `mode`, member KPI ids, description — live in the `kpis.json` `.gates` registry (schema v2,
§8): `threshold` runs the numeric loop against the member KPI, `count` consumes `metrics/proof-regressions.json`
(pass only when `count` = 0), `spc-signal` consumes `metrics/spc.json` (pass only while the member chart's
`signal` = `none`). `quality-gates.yml` wires scopes and jobs only.

**Phase-exit quality gates** — evaluated by `gate-check phase` + QA review; feed the §58 verification report
evidence pack. The registry's `dp_gate` names the first DP-gated exit at which each gate is evaluated, then
re-evaluated at later exits (KPI-G1..G3, G6 → DP-G2; KPI-G4, G5 → DP-G3):

| Gate ID | KPI | From | Semantics |
| --- | --- | --- | --- |
| KPI-G1 | KPI-01 | P1 | numeric hard gate: ≥ 0.80 |
| KPI-G2 | KPI-02 | P1 | numeric hard gate: ≥ 0.90 |
| KPI-G3 | KPI-20 | P1 | numeric hard gate: = 1.00 (ALCOA+ completeness) |
| KPI-G4 | KPI-05 | P2 | numeric once baseline ratified; PENDING = fail-closed before that |
| KPI-G5 | KPI-06 | milestone | human review; deviation requires CAPA |
| KPI-G6 | KPI-08..12, KPI-15 (+ KPI-25 from P2) | P1 | guardrail review: DORA jointly (§63) + churn + developer friction; no single-metric optimization |

Deviation handling (GxP): a gate waiver is a **documented deviation** with root cause, impact assessment,
CAPA, and QA signature, archived with the phase evidence pack. Silent waivers are program-level audit
findings.

### 5.2 CI quality-gate configuration

```yaml
# quality-gates.yml — CI quality-gate configuration (excerpt)
# Thresholds and gate modes are OWNED by .reports/data/kpis.json (.gates registry, v2); this file only wires scopes and jobs.
version: 1
catalog: .reports/data/kpis.json
metrics: .reports/data/metrics/latest.json      # merged per-PR measurements, keyed by KPI id

merge_gates:                                    # run on every PR; any FAIL blocks merge (fail-closed)
  - id: KPI-C1                                  # threshold (KPI-19): axiom audit == 0
  - id: KPI-C2                                  # threshold (KPI-07): wall-time p95; PENDING (fail-closed) until P0 baseline ratified
  - id: KPI-C3                                  # threshold (KPI-03): extraction success on changed targets
    min_denominator: 5                          # below this, defer to weekly rollup
  - id: KPI-C4                                  # count: metrics/proof-regressions.json .count == 0
  - id: KPI-C5                                  # spc-signal: metrics/spc.json .charts.KPI-21.signal == none
    scope: tool-release                         # evaluated on tool-release runs only

phase_gates:                                    # evaluated at phase exit with QA sign-off (GAMP 5-style)
  - { id: KPI-G1, kpi: KPI-01, from: P1 }
  - { id: KPI-G2, kpi: KPI-02, from: P1 }
  - { id: KPI-G3, kpi: KPI-20, from: P1 }
  - { id: KPI-G4, kpi: KPI-05, from: P2 }       # fail-closed PENDING until baseline ratified
  - { id: KPI-G5, kpi: KPI-06, mode: review }   # unit-economics review; deviations need CAPA
  - { id: KPI-G6, kpis: [KPI-08, KPI-09, KPI-10, KPI-11, KPI-12, KPI-15, KPI-25], mode: review, from: P1 }  # KPI-25 joins the review from P2

deviation_policy:
  waiver: documented-deviation + CAPA + QA-signature
  archive: evidence/<year>/<GXP-EV-id>/ per GXP-DR-05 (06-gxp §11); gate-pack rendered into the PRD §58 verification report
```

```yaml
# .github/workflows/verify.yml (excerpt) — job wiring
jobs:
  extract:      # runs extractor, emits metrics/extract.json (KPI-03/04/21 raw)
  lean-check:   # runs Lean, emits metrics/lean-check.json + metrics/proof-coverage.json (KPI-02/05/06/07/17 raw)
  axiom-audit:  # #print axioms scan, emits metrics/axiom-audit.json (KPI-19)
  proof-regression:  # proof-regression check, emits metrics/proof-regressions.json (KPI-C4 feed)
  merge-gates:
    needs: [extract, lean-check, axiom-audit, proof-regression]
    steps:
      - run: .reports/bin/gate-check merge
  phase-gates:
    if: vars.PHASE_EXIT == 'true'
    steps:
      - run: .reports/bin/gate-check phase
```

### 5.3 `gate-check` — fail the build when a gate KPI crosses threshold

```bash
#!/usr/bin/env bash
# gate-check <merge|phase> — evaluate the kpis.json gates registry (.gates) for this scope.
# Fail-closed: missing data, unknown operator/mode, or non-numeric (un-ratified) threshold => FAIL/PENDING.
# Mode threshold:  gate passes when  measured <operator> value  on the member KPI.
# Mode count:      gate passes only when the feed reports count == 0.
# Mode spc-signal: gate passes only when the feed reports signal == none for the member KPI.
set -euo pipefail

SCOPE="${1:?usage: gate-check <merge|phase>}"
CATALOG="${GATE_CATALOG:-.reports/data/kpis.json}"
METRICS="${GATE_METRICS:-.reports/data/metrics/latest.json}"
FEEDS="$(dirname "$METRICS")"

[ -f "$CATALOG" ] || { echo "GATE SYSTEM FAIL: catalog missing: $CATALOG"; exit 1; }
[ -f "$METRICS"  ] || { echo "GATE SYSTEM FAIL: metrics missing: $METRICS";  exit 1; }

fail=0
# Gate ids for this scope come from quality-gates.yml, wired via GATE_KPIS in the workflow job
# (merge: KPI-C1..C5; phase: KPI-G1..G4). Ids resolve against the .gates registry (kpis.json v2).

IFS=',' read -ra IDS <<< "${GATE_KPIS:?GATE_KPIS must list gate ids for this scope, e.g. KPI-C1,KPI-C2,KPI-C4}"
for gid in "${IDS[@]}"; do
  gate="$(jq -c --arg id "$gid" '((.gates.merge // []) + (.gates.phase // []))[] | select(.id == $id)' "$CATALOG")"
  [ -n "$gate" ] || { echo "GATE SYSTEM FAIL: $gid not in gates registry"; fail=1; continue; }
  mode="$(jq -r '.mode' <<<"$gate")"
  # Status-feed modes: first-class inputs, evaluated outside the numeric-threshold loop.
  if [ "$mode" = "count" ] || [ "$mode" = "spc-signal" ]; then
    src="$(jq -r '.source' <<<"$gate")"          # registry source is repo-relative (metrics/…)
    feed="$FEEDS/${src##*/}"                     # feed artifacts live in the metrics dir (§7.3)
    if [ "$mode" = "count" ]; then
      # proof-regression emitter: any emitted regression fails the merge
      n="$(jq -r '.count // empty' "$feed" 2>/dev/null)" || n=""
      if ! [[ "$n" =~ ^[0-9]+$ ]]; then echo "GATE FAIL $gid: NO DATA (fail-closed)"; fail=1
      elif [ "$n" -eq 0 ]; then echo "gate pass  $gid: 0 proof regressions"
      else echo "GATE FAIL $gid: proof-regression count=$n (> 0)"; fail=1; fi
    else
      # spc-rollup verdict: an active signal on the member chart fails (stop-the-line)
      kpi="$(jq -r '.kpis[0]' <<<"$gate")"
      sig="$(jq -r --arg k "$kpi" '.charts[$k].signal // empty' "$feed" 2>/dev/null)" || sig=""
      if [ -z "$sig" ]; then echo "GATE FAIL $gid: NO DATA (fail-closed)"; fail=1
      elif [ "$sig" = "none" ]; then echo "gate pass  $gid: SPC in control ($kpi)"
      else echo "GATE FAIL $gid: SPC signal=$sig on $kpi"; fail=1; fi
    fi
    continue
  fi

  # mode: threshold — numeric evaluation against the member KPI.
  id="$(jq -r '.kpis[0]' <<<"$gate")"
  entry="$(jq -r --arg id "$id" '.kpis[] | select(.id == $id)' "$CATALOG")"
  [ -n "$entry" ] || { echo "GATE SYSTEM FAIL: $id not in catalog"; fail=1; continue; }

  measured="$(jq -r --arg id "$id" '.[$id] // empty' "$METRICS")"
  if [ -z "$measured" ]; then
    echo "GATE FAIL $id: NO DATA (fail-closed)"; fail=1; continue
  fi
  op="$(jq -r --arg id "$id" '.kpis[] | select(.id == $id) | .threshold.operator' "$CATALOG")"
  thr="$(jq -r --arg id "$id" '.kpis[] | select(.id == $id) | .threshold.value' "$CATALOG")"

  verdict="$(awk -v m="$measured" -v o="$op" -v t="$thr" 'BEGIN {
    if (m == "" || t == "" || m !~ /^-?[0-9.]+$/ || t !~ /^-?[0-9.]+$/) { print "PENDING"; exit }
    if (o == "ge") r = (m >= t); else if (o == "le") r = (m <= t)
    else if (o == "gt") r = (m > t);  else if (o == "lt") r = (m < t)
    else { print "PENDING"; exit }        # unknown operator => fail-closed
    print (r ? "PASS" : "FAIL")
  }')"
  case "$verdict" in
    PASS)    echo "gate pass  $id: $measured $op $thr" ;;
    FAIL)    echo "GATE FAIL $id: measured=$measured required $op $thr"; fail=1 ;;
    PENDING) echo "GATE PENDING $id: non-numeric or unknown operator (baseline not ratified) — fail-closed"; fail=1 ;;
  esac
done

if [ "$fail" -ne 0 ]; then
  echo "quality gate: BLOCKED (scope=$SCOPE)"
else
  echo "quality gate: PASSED (scope=$SCOPE)"
fi
exit "$fail"
```

Enforcement notes:

- `GATE_KPIS` comes from `quality-gates.yml` scope wiring and lists **gate registry ids**: merge:
  `KPI-C1,KPI-C2,KPI-C3,KPI-C4,KPI-C5`; phase: `KPI-G1,KPI-G2,KPI-G3,KPI-G4`. Each id resolves in the
  `.gates` registry (kpis.json v2), which supplies its mode, member KPI(s) and status-feed source;
  `threshold` gates run the numeric loop, `count`/`spc-signal` gates consume their feeds (§5.3).
- Fail-closed is deliberate: in a GxP program, an unmeasured gate is an unverified claim, and an unverified
  claim must not ship [@.agents/092-ricky-w-butler.md].
- The gate verdict (per-KPI lines + summary) is archived to `.reports/data/metrics/gate-verdict.json` and is
  itself evidence (ALCOA+: attributable to the run, contemporaneous, original).

---

## 6. SPC method (statistical process control)

SPC distinguishes **common cause** (the process working as designed) from **special cause** (something
changed) so the team reacts to signals, not noise — and, critically, does not "improve" a stable process by
tampering with it [@.agents/095-w-edwards-deming.md].

### 6.1 Chart selection

| Monitored quantity | Chart | Inputs | Baseline window |
| --- | --- | --- | --- |
| Translator defect rate (KPI-21) | **u-chart** (defects per extraction batch, batch = 50 targets) | triage board × extractor provenance | ≥ 10 batches in P0 |
| Proof-breakage incidence (review input feeding KPI-05/KPI-14 reviews — not a KPI chart) | **p-chart** (fraction of gated PRs with ≥ 1 proof breakage, weekly) | `lean-check` provenance | ≥ 4 weeks in P0 |
| Defect escape rate (KPI-14) | **p-chart** (fraction of verified components with ≥ 1 escaped critical defect, per release) | triage board × boundary census | ≥ 4 releases in P0–P1 |

### 6.2 Limits and signals

- u-chart: CL = ū (mean defects/batch); UCL/LCL = ū ± 3·√(ū/n), n = 50.
- p-chart: CL = p̄; UCL/LCL = p̄ ± 3·√(p̄(1−p̄)/n̄), n̄ = mean weekly gated PRs; LCL clipped at 0.
- **Signals** (Nelson / Western Electric, adapted): (R1) any point beyond a 3σ limit; (R2) 8 consecutive
  points on one side of CL; (R3) 6 consecutive monotonically rising or falling points.
- **Response**: R1/R2 on the u-chart (translator) → stop-the-line: tool releases blocked (KPI-C5),
  special-cause investigation before any further extraction work. R2 downward on the p-chart is *also* a
  signal: a genuine improvement must be understood (which change caused it?) and only then becomes the new
  baseline at the next phase boundary — never silently retargeted mid-phase (Basili experience-factory
  discipline [@.agents/096-victor-r-basili.md]).
- **Limits are frozen for the phase.** Recomputation happens only at phase boundaries with ≥ 10 fresh
  batches/weeks, recorded in the quarterly catalog revision.

### 6.3 Example: translator defect u-chart (illustrative values)

ū = 2.0 defects per 50-target batch → UCL = 2.60, CL = 2.00, LCL = 1.40.
Lines plotted: measured series, UCL, CL, LCL. Week 5 (5.2 > UCL 2.60) is an R1 special-cause signal →
stop-the-line.

```mermaid
xychart-beta
    title "u-chart: translator defects per extraction batch (illustrative, n=50)"
    x-axis [w01, w02, w03, w04, w05, w06, w07, w08, w09, w10]
    y-axis "defects per batch" 0 --> 6
    line [2.1, 1.8, 2.3, 2.0, 5.2, 2.2, 1.9, 2.1, 1.7, 2.0]
    line [2.6, 2.6, 2.6, 2.6, 2.6, 2.6, 2.6, 2.6, 2.6, 2.6]
    line [2.0, 2.0, 2.0, 2.0, 2.0, 2.0, 2.0, 2.0, 2.0, 2.0]
    line [1.4, 1.4, 1.4, 1.4, 1.4, 1.4, 1.4, 1.4, 1.4, 1.4]
```

Legend: line 1 = measured defects/batch; line 2 = UCL 2.60; line 3 = CL 2.00; line 4 = LCL 1.40.
w05 breaches UCL → KPI-C5 blocks tool release until cause is found and eliminated or common-cause status
is re-established.

### 6.4 Example: proof-breakage p-chart (illustrative values)

p̄ = 0.12, n̄ = 40 gated PRs/week → UCL = 0.274, CL = 0.120, LCL = 0 (clipped). From w05, 6 consecutive points
sit below CL; w03 (0.12) sits exactly on the CL and breaks the earlier run. The adapted R2 rule needs 8
consecutive, so this is not yet a signal: keep plotting. A run reaching 8 is the R2 shift: investigate (likely
a genuine improvement from a proof-robustness change), attribute the cause, and reset the baseline only at the
next phase boundary.

```mermaid
xychart-beta
    title "p-chart: gated PRs with proof breakage per week (illustrative, n-bar=40)"
    x-axis [w01, w02, w03, w04, w05, w06, w07, w08, w09, w10]
    y-axis "fraction of PRs" 0 --> 0.35
    line [0.14, 0.11, 0.12, 0.15, 0.10, 0.09, 0.11, 0.08, 0.10, 0.09]
    line [0.274, 0.274, 0.274, 0.274, 0.274, 0.274, 0.274, 0.274, 0.274, 0.274]
    line [0.12, 0.12, 0.12, 0.12, 0.12, 0.12, 0.12, 0.12, 0.12, 0.12]
```

Legend: line 1 = weekly breakage fraction; line 2 = UCL 0.274; line 3 = CL 0.120.

---

## 7. Measurement pipeline and dashboards

### 7.1 Pipeline (emission points)

```mermaid
flowchart LR
    subgraph CI["Evidence pipeline (CI jobs, integration build, periodic/manual emitters)"]
        EX["extract<br/>(KPI-03, KPI-04, KPI-21 raw)"]
        GEN["gen-lean<br/>(KPI-18 raw)"]
        LC["lean-check<br/>(KPI-02, KPI-05, KPI-06, KPI-07, KPI-17 raw)"]
        AX["axiom-audit<br/>(KPI-19, KPI-02 sorry-free)"]
        DS["diffstat<br/>(KPI-15)"]
        DO["dora-collector<br/>(KPI-08..12)"]
        CC["coverage-census<br/>(KPI-01, KPI-04 links)"]
        TR["timesheets + findings log<br/>(KPI-05, KPI-06, KPI-13, KPI-24)"]
        TB["triage board export<br/>(KPI-14, KPI-16, KPI-21)"]
        PRG["proof-regression<br/>(KPI-C4 feed)"]
        TMX["traceability-matrix<br/>(integration build: KPI-20)"]
        PSV["pilot survey + commercial log<br/>(KPI-22, KPI-23)"]
        FRC["CI PR timing + dev survey<br/>(KPI-25)"]
    end
    CI --> MJ[".reports/data/metrics/latest.json<br/>(merged, keyed by KPI id)"]
    MJ --> GC["gate-check<br/>(KPI-C1..C5 verdicts)"]
    GC -->|"pass"| MR["merge allowed"]
    GC -->|"fail"| RJ["merge blocked"]
    MJ --> HS["weekly rollup<br/>metrics/history-YYYY-Www.json"]
    HS --> SPC["spc-rollup<br/>(u-chart, escape p-chart, verdicts)"]
    SPC --> TRG["tool-release gate KPI-C5"]
    HS --> DB["dashboard<br/>(kpis.json contract, section 8)"]
    HS --> PG["phase-exit gate pack<br/>(KPI-G1..G6 + evidence, QA sign-off)<br/>rendered into PRD §58 report"]
```

### 7.2 Emission-point contract

| CI job / emitter | Emits (fields) | Feeds KPIs | Artifact |
| --- | --- | --- | --- |
| `extract` | `extraction.ok`, `extraction.attempted`, `files.skipped`, construct census, cache stats | KPI-03, KPI-04, KPI-21 | `metrics/extract.json` |
| `gen-lean` | generation time, cache hits/invalidations | KPI-18 | `metrics/gen-lean.json` |
| `lean-check` | wall ms, breakage events + provenance, battery/auto-discharge stats; proof-coverage join with `axiom-audit` | KPI-02, KPI-05, KPI-06, KPI-07, KPI-17 | `metrics/lean-check.json`, `metrics/proof-coverage.json` |
| `axiom-audit` | per-invariant axiom sets, `sorryAx` count | KPI-19, KPI-02 | `metrics/axiom-audit.json` |
| `proof-regression` | `count` of gated invariants that lost their proof vs the release baseline | KPI-C4 | `metrics/proof-regressions.json` |
| `diffstat` | `proofs_modified`, `prod_prs`, line deltas | KPI-15 | `metrics/churn.json` |
| `dora-collector` | deploy/restore/rework events | KPI-08..12 | `metrics/dora.json` |
| `coverage-census` | register × spec index | KPI-01, KPI-04 | `metrics/coverage.json` |
| timesheets + findings log | hours, attributed findings | KPI-05, KPI-06, KPI-13, KPI-24 | monthly export (manual, reviewed) |
| triage board export | defects, escapes, ambiguity entries | KPI-14, KPI-16, KPI-21 | monthly export (manual, reviewed) |
| `traceability-matrix` (integration build) | URS→FR→DS→BDD→KPI link completeness per gated invariant | KPI-20 | `metrics/traceability.json` |
| pilot survey + commercial log | stakeholder scores, WTP conversation artifacts (recorded manually, committed as ALCOA+ evidence) | KPI-22, KPI-23 | `metrics/stakeholder.json`, `metrics/commercial.json` |
| CI PR timing + developer survey | PR-cycle minutes attributable to verification; quarterly survey aggregate | KPI-25 | `metrics/friction.json` |
| `gate-check` | per-gate verdicts | all gates | `metrics/gate-verdict.json` |
| `spc-rollup` | per-chart CL/UCL/LCL + `signal` (`none`/`R1`/`R2`/`R3`), keyed by KPI id | KPI-21 (u-chart), KPI-14 (escape p-chart) | `metrics/spc.json` |

The verifier's own counters (§107: files analyzed/skipped, Effect operations recognized, unsupported
operations, IR nodes, obligations generated/proven, Lean compile/proof-check time, cache hit rate) are the
raw feed for KPI-03/04/07/17/21 — KPI-18's cache hit rate comes from the `gen-lean` emitter — so the tool is
monitored independently of application KPIs, as §107 requires.

### 7.3 Dashboard data contract

- **Catalog:** `.reports/data/kpis.json` (schema below) — definitions, thresholds, owners, guards. Versioned;
  quarterly revisions only.
- **Current:** `.reports/data/metrics/latest.json` — flat object keyed by KPI id, merged from job artifacts.
- **History:** `.reports/data/metrics/history-YYYY-Www.json` — weekly rollups; source for trend lines and
  SPC charts.
- **Verdicts:** `.reports/data/metrics/gate-verdict.json` and `metrics/spc.json`.

Dashboard mock wireframe (rendered by the static HTML report site):

```text
+-------------------------------------------------------------------------------+
| Effect Lean — Verification KPI Dashboard        catalog v2 · 2026-09-22       |
+--------------------------------+----------------------------------------------+
| GATE STATUS (current merge)    | COVERAGE (PRD §59 — never conflated)         |
|  KPI-C1 axiom audit      PASS  |  KPI-01 invariant coverage  0.83  [gate>=0.80]|
|  KPI-C2 CI wall time     PASS  |  KPI-02 proof coverage      0.92  [gate>=0.90]|
|  KPI-C3 extraction       PASS  |  KPI-04 semantic coverage   0.61  [watch]    |
|  KPI-C4 regressions     PASS   |                                              |
|  KPI-C5 SPC verdict      WATCH |  PHASE GATES (next exit)                     |
+--------------------------------+  KPI-G1 [PASS] KPI-G2 [PASS] KPI-G3 [1 gap]  |
| SPC CONTROL CHARTS             |  KPI-G4 [PENDING baseline] KPI-G6 [review]   |
|  KPI-21 u-chart  (CL 2.0)  !w05|                                              |
|  KPI-14 escape p-chart    ok   |  ECONOMICS (§60.5/§64)                       |
+--------------------------------+  KPI-06 €/invariant  trend v   KPI-24 ROI n/a|
| TREND: proof churn r2 | cache hit | DORA strip (joint, §63)                   |
+-------------------------------------------------------------------------------+
```

Dashboard rules: gate status is fetched from verdict artifacts (never recomputed client-side); every tile
links to its KPI row in the catalog and its history series; the §59 coverage tiles are always shown
together (non-conflation rule). The proof-breakage p-chart (§6.4) renders as a review-input annotation in
the KPI-05 review pack — never as the KPI-14 chart, which is the escape-rate p-chart (§6.1).

---

## 8. `kpis.json` data contract

Machine-readable catalog consumed by `gate-check`, the dashboard, and the integration traceability matrix
(KPI column of URS→FR→DS→BDD→KPI→Evidence). Every KPI in §4 appears here with the same ID.

```json
{
  "version": 2,
  "updated": "2026-09-22",
  "kpis": [
    {
      "id": "KPI-01",
      "name": "Critical invariant coverage",
      "goal": "G1",
      "question": "Q1.1",
      "formula": "formally specified critical invariants / identified critical invariants",
      "source": "coverage-census job -> metrics/coverage.json",
      "target": ">= 0.80 of selected scope (PRD 60.1)",
      "threshold": { "gate": true, "operator": "ge", "value": 0.8 },
      "phase": "P1",
      "owner": "092-ricky-w-butler",
      "cadence": "weekly + phase exit",
      "guard": "denominator frozen at phase start; register changes via change control; spec must link URS->BDD scenario to count"
    }
  ],
  "gates": {
    "merge": [
      { "id": "KPI-C1", "mode": "threshold", "kpis": ["KPI-19"],
        "description": "axiom audit: sorryAx / unapproved axiom count = 0 (absolute, fail-closed)" },
      { "id": "KPI-C2", "mode": "threshold", "kpis": ["KPI-07"],
        "description": "p95 CI proof-check wall time; fail-closed PENDING until the Phase-0 baseline is ratified (PRD 50)" },
      { "id": "KPI-C4", "mode": "count", "kpis": ["KPI-02"], "source": "metrics/proof-regressions.json",
        "description": "passes only when the proof-regression emitter reports count = 0" },
      { "id": "KPI-C5", "mode": "spc-signal", "kpis": ["KPI-21"], "scope": "tool-release", "source": "metrics/spc.json",
        "description": "passes only while the KPI-21 u-chart is in control (signal = none)" }
    ],
    "phase": [
      { "id": "KPI-G1", "mode": "threshold", "kpis": ["KPI-01"], "from": "P1", "dp_gate": "DP-G2",
        "description": "numeric hard gate: invariant coverage >= 0.80 at the DP-G2 phase exit (P1) and later exits" }
    ]
  }
}
```

The full catalog (all 25 KPI-01..KPI-25 entries with the exact formulas, sources, targets, thresholds,
owners, cadences and guards from §4, plus the full gates registry — KPI-C1..C5 and KPI-G1..G6 with their
`dp_gate` cross-links into the Development Plan gates DP-G1..G4) is maintained at
**`.reports/data/kpis.json`**. Field notes:

- `threshold.gate` — `true` only for numerically enforced gates (see §5.1); review-mode gates (KPI-G5/G6)
  have `gate: false` and are enforced by process, with the review recorded as GxP evidence.
- `threshold.value` — numeric when ratified; a descriptive string while baseline-pending (fail-closed at
  `gate-check`, §5.3).
- `phase` — phase at which the KPI becomes **enforced** (measurement may start earlier; see §1 legend).
- `gates.*.mode` — `threshold` | `count` | `spc-signal` on merge gates; `threshold` | `review` on phase
  gates; pass/fail semantics in §5.3.
- `gates.phase[].dp_gate` — Development Plan exit gate (DP-G1..G4) at which the KPI gate is first
  evaluated, then re-evaluated at later exits (integration cross-link `KPI-G* ↔ DP-*`).

---

## 9. Measurement policy

1. **Baselines before targets (PRD §60).** P0 is measure-only. Provisional targets are labeled and become
   binding only through a ratified catalog revision backed by ≥ 4 weeks / ≥ 30 data points
   [@.agents/100-watts-s-humphrey.md]: proof-maintenance cost must be measured before it can be reduced.
2. **No vanity metrics.** Proof counts, lemma counts and LOC-proven are banned (PRD §61). If a proposed
   metric has no GQM question, it is rejected at the quarterly revision [@.agents/096-victor-r-basili.md].
3. **Measurement review ritual.** Weekly metric review (process, not people), monthly SPC review, phase-exit
   QA gate review, quarterly catalog revision, quarterly experience-factory packaging of reusable
   invariant/proof patterns into `Contracts/` [@.agents/092-ricky-w-butler.md].
4. **Anti-gaming is part of the metric.** Each KPI ships with its guard (§4 column); a guard that cannot be
   automated is a review-gate duty of the owner persona [@.agents/095-w-edwards-deming.md].
5. **One denominator per claim.** Every percentage names its denominator explicitly (identified vs selected
   vs supported subset) — PRD §59's coverage concepts are never conflated, and §60.3's "supported subset" is
   the only legal denominator for KPI-03.
6. **DORA stays a guardrail.** The five delivery metrics are reviewed jointly; optimizing any single one is
   a review finding (PRD §63 [E14]) [@.agents/073-byron-cook.md].
7. **Evidence follows ALCOA+.** Measurement data is attributable (job + persona), contemporaneous (logged at
   event time, no reconstruction), original (emitter artifacts, not transcriptions), accurate (cross-checked:
   e.g. verified counts come from the axiom audit, not self-report) [@.agents/092-ricky-w-butler.md].
8. **Economics use real data.** KPI-06/KPI-24 use client/project data and actuals as they accrue (§64–65);
   the §65 example (0.05 × €2,000,000 = €100,000 exposure vs €60,000 program cost) is illustrative only,
   never cited as a forecast [@.agents/097-barry-w-boehm.md].

---

## 10. Traceability

| PRD anchor | Covered by |
| --- | --- |
| §50 performance requirements / §51 incremental verification | KPI-07, KPI-18 (CI bottleneck guard; cache keys) |
| §59.1–59.3 formal coverage | KPI-01, KPI-02, KPI-04 (+ non-conflation rule P-6) |
| §60.1–60.6 KPI framework | KPI-01, 02, 03, 05, 06, 07 (§60.6 CI duration), 08–12; baseline policy §9 |
| §61 proof effectiveness | KPI-13 (§61 finding classes as the only legal evidence events) |
| §62 defect escape | KPI-14 (no fixed % claim; pilot produces evidence) |
| §63 DORA guardrails | KPI-08..12 as joint guardrail review [KPI-G6] |
| §64–65 ROI model | KPI-24 (risk-adjusted, assumption register) |
| §94 pilot business KPIs | 12 of 13 §94 rows map to KPIs: KPI-01, 02, 03, 05 (proof-maintenance effort), 06, 07, 08, 11, 12, 13 ("Critical defects found"), 22, 23. Uncovered: row 4 "Median proof effort" (initial proof authoring; KPI-05 covers maintenance only) — visible audit item for the next quarterly catalog revision (GQM G3). KPI-14 traces to §62, not §94 |
| §107 verifier observability | emission-point contract §7.2 (tool monitored independently) |
| §108 performance dashboard | dashboard contract + wireframe §7.3 |
| §109 proof churn | KPI-15 (both PRD ratios) |
| §110 requirement churn | KPI-16 (qualitative log + count) |

Cross-links at integration: `KPI-G* ↔ DP-G1..G4` (per-gate bindings in the kpis.json `.gates` registry),
`KPI-01/02/04 ↔ ARC-C*/API-*` (coverage defined by architecture/API decisions), `KPI-20 ↔ BDD-S*` (Gherkin
scenario links), `KPI-20 ↔ GXP-*` (evidence pack requirements).
