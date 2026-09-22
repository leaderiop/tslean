# XX — Measurement: the process measures itself

> **Document ID:** HARNESS-XX-MEAS · **Version:** 0.1 · **Date:** 2026-09-22 · **Status:** Baseline · **Upstream:** EL-COUNCIL-07-SPECS

## 1. Purpose and inputs

This is the measurement layer of the harness. The stage documents (`../01-idea/README.md` … `../06-docs-writing/README.md`) say what to do; this document says **how the doing is measured, how the numbers are kept honest, and what is deliberately not measured**. It applies at every stage — like `../traceability.md` and `../evidence-gxp.md`, it is cross-cutting, not a phase.

Four inputs, all read in full on 2026-09-22:

| Input | What it contributes |
|---|---|
| `EL-COUNCIL-05` (`.reports/council/05-kpis-metrics.md`) | The 25-KPI catalog, GQM tree G1–G5, two enforcement planes (CI merge gates KPI-C1..C5, phase-exit gates KPI-G1..G6), SPC method, measurement principles P-1..P-7, review rituals |
| `EL-COUNCIL-06` §9 (`.reports/council/06-gxp-assurance.md`) | Fagan inspection gates GXP-FI-00..04, defect classification (severity major/minor; type omission/incorrect/ambiguous/inconsistent/extraneous), per-inspection metrics block (`defect_density` in defects/KLOC "feeds KPI trend") |
| `EL-COUNCIL-07` (`.reports/council/07-specs-docs-authoring.md`) | SPD-P10 ("the doc system measures itself"), §12 GQM table for the six doc-system KPIs, SPD-C2/C3 (dated standing gaps; checkers document their own limits) |
| `../qadi/` | Measurement-honesty precedents: CCR-QD-040 (benchmark ranges), CCR-QD-037 (mutation survivors individually classified), CCR-QD-121 + `definitions-of-done.md:130-134` (dated 207/376 format:check snapshot), CCR-QD-035 (six docs claimed CI when none existed), CCR-QD-075 (a described-but-not-executed gate "is quoted as evidence"; a reader mistook a devtools-only mutation score for the whole picture), coverage policy, `pnpm bench` not a gate (ADR-QD-034) |
| Personas | @.agents/095-w-edwards-deming.md (SPC, anti-gaming, measure process not people), @.agents/096-victor-r-basili.md (GQM, experience factory), @.agents/097-barry-w-boehm.md (cost per verified invariant, risk exposure), @.agents/100-watts-s-humphrey.md (PSP/TSP: measurement precedes improvement), @.agents/086-julien-verlaguet.md (Infer triage culture: which findings matter, not how many) |

Position in the harness: the loop in `../00-process-model/README.md` emits evidence at every gate; `../evidence-gxp.md` makes that evidence ALCOA+; this document makes the *process itself* — gate catches, defect densities, effort, cost — into measured data with thresholds, owners, and anti-gaming guards. The upstream decision is SPD-P10: the doc system measures itself, and the same discipline extends to the whole loop.

## 2. Practices

### MEAS-P1: Derive every metric through GQM — Goal → Question → Metric — or delete it

**Grounding.** @.agents/096-victor-r-basili.md: GQM builds metrics from questions that matter ("can we restore a proof after a refactor, and at what cost?"), so each metric traces to a decision it informs. `EL-COUNCIL-05` P-2 makes it a deletion rule: "Every metric traces to a decision. GQM or delete. A metric nobody would act on is removed at the quarterly catalog revision." P-4 bans vanity metrics outright (proof counts, lemma counts, LOC proven) per PRD §61: "the important measure is not number of proofs but evidence produced per verification effort."

**Mechanism.** Every KPI carries exactly one primary GQM link; the quarterly catalog revision (owner: Basili role) is the only place metrics enter or leave. A proposed metric with no GQM question is rejected at the revision, not parked.

**The GQM table.** `EL-COUNCIL-05` organizes 25 KPIs under five goals; `EL-COUNCIL-07` §12 adds six doc-system KPIs mapped onto the *same* GQM discipline (its SPD-P10 feed). Combined table:

| Goal | Question | Metric (ID) | Source | Threshold action |
|---|---|---|---|---|
| G1 Verify the right things | Are critical invariants formally specified? | KPI-01 critical invariant coverage (PRD §60.1) | coverage-census → `coverage.json` | ≥ 0.80 of selected scope; phase gate KPI-G1 from P1; denominator frozen at phase start |
| G1 | Are selected invariants machine-checked? | KPI-02 proof coverage (PRD §60.2) | `lean-check` + `axiom-audit` | ≥ 0.90, sorryAx-free only; per-PR regression count gate KPI-C4 |
| G1 | How much of the boundary is modeled? | KPI-04 semantic code coverage (PRD §59.3) | extract AST census | WATCH; never reported without KPI-01/02 (non-conflation, P-6) |
| G2 Trust the verification | Do gated proofs depend only on approved axioms? | KPI-19 TCB/axiom audit | `axiom-audit` | = 0, absolute from first commit; merge gate KPI-C1, fail-closed |
| G2 | Is the evidence chain complete per invariant? | KPI-20 ALCOA+ completeness | traceability-matrix job | = 1.00; phase gate KPI-G3; no waiver without CAPA |
| G2 | Does the translator defect, and how often? | KPI-03 extraction success; KPI-21 translator defects/batch | `extract` → `metrics/extract.json`; SPC u-chart | ≥ 0.90 on supported subset (only legal denominator); u-chart in control, signal blocks tool release (KPI-C5, stop-the-line) |
| G3 Sustain the toolchain | What does proof repair cost, and is it coupled to implementation? | KPI-05 proof maintenance cost (PRD §60.4); KPI-15 proof churn (PRD §109) | breakage provenance + contemporaneous PSP log; diffstat | p90 ≤ 2.0 × P0 median (fail-closed PENDING until ratified); churn r2 ≤ 1.0 steady-state |
| G3 | What does one verified invariant cost? | KPI-06 cost per verified invariant (PRD §60.5) | audited timesheets ÷ axiom-audit-verified count | ≤ envelope set at P1 exit, trend downward; review gate KPI-G5 |
| G3 | Does automation scale within CI budgets? | KPI-07 CI wall time p95 (PRD §50); KPI-17 auto-discharge; KPI-18 cache hit rate | CI timers → `metrics/lean-check.json`, `gen-lean.json` | PENDING (fail-closed) until P0 baseline ratified; gated scope cannot be shrunk to pass |
| G4 Protect delivery | Did lead time / deploy friction / instability regress? | KPI-08..12 DORA five | pipeline events, never self-report | Joint guardrail review KPI-G6 (PRD §63); optimizing one alone is a review finding |
| G4 | What developer friction does verification add? | KPI-25 verification-attributable PR-cycle minutes | CI PR timing + anonymized survey | WATCH; no numeric target before P2 baseline |
| G5 Evidence the value | What did proof find before production? | KPI-13 proof effectiveness (PRD §61 finding classes only) | QA-attributed findings log ÷ engineer-hours | WATCH; author self-claims excluded; deduped by triage board |
| G5 | Do verified components escape fewer critical defects? | KPI-14 defect escape (PRD §62) | double-blind triage × frozen census; escape p-chart | WATCH; SPC-monitored; no fixed % reduction claimed |
| G5 | Did formalization expose ambiguous requirements? | KPI-16 ambiguity exposure log (PRD §110) | spec-review log linked to URS | Growing log is positive; **no quota** — a quota manufactures ambiguity |
| G5 | Is the program risk-adjusted ROI-positive? | KPI-24 ROI (PRD §64–65) | finance actuals + assumption register | ≥ 0 at P3 review; every assumption owned with review date |
| *(doc system)* Docs cannot drift silently | Are gates catching real drift? | Doc-drift defects caught by gates per month (registry/link/surface/anchor) | gate logs (`EL-COUNCIL-07` §12) | 0 catches over a quarter ⇒ gates mis-targeted ⇒ review checkers |
| *(doc system)* Human review is effective and measured | What defect density does Fagan find per doc class? | defects/KLOC per inspection (GXP-FI-00..04) | `inspections/*.yaml` metrics block (`EL-COUNCIL-06` §9) | Rising density on `critical` ⇒ authoring-quality CAPA (GXP-FM-03 feed) |
| *(doc system)* The traceability spine is complete | Is every requirement bound to evidence? | % URS with FR+scenario+EV chain | `check-traceability` | Target 100%, mechanically enforced; any gap blocks merge by construction |
| *(doc system)* Docs teach correctly | Do compiled examples stay compilable? | doc-example compile failures per gate run | `check-doc-examples` | > 0 fails the gate (by construction) |
| *(doc system)* Spec churn is visible | How often do specs change vs code? | spec-flagged PR ratio (§115) + spec-weakening CAPAs | PR metadata + CAPA register | Weakening CAPAs > 0 ⇒ GXP-FM-10 review at phase gate |
| *(doc system)* The system stays affordable | What does authoring+maintaining a spec cost? | authoring hours per component spec; doc-gate wall-clock share of `pnpm check` | timesheets + CI timing | Gates > 10% of CI wall-clock ⇒ optimize or split; timing watched, never asserted in scenarios (BDD-AP5) |

**Precedent.** `EL-COUNCIL-05` §3 (GQM tree), §4 (25 KPIs, each with a guard column); `EL-COUNCIL-07` §12; PRD §60.1–60.6, §61.

### MEAS-P2: Baselines before targets — measure the cost before claiming the reduction

**Grounding.** @.agents/100-watts-s-humphrey.md: PSP's premise is that engineers can measure and manage their own defect rates — and `Managing the Software Process` argument: *measurement precedes improvement*. `EL-COUNCIL-05` P-1: "No improvement claim without a measured baseline. Provisional targets are marked and ratified only after ≥ 4 weeks or ≥ 30 data points." Policy §9.1: "proof-maintenance cost must be measured before it can be reduced."

**Mechanism.** P0 is measure-only. Gates whose threshold depends on a not-yet-ratified baseline (KPI-05's "2.0 × P0 median", KPI-07's p95) hold at **fail-closed PENDING** — an unmeasured gate is an unverified claim and must not ship. The flagship application: KPI-05 records engineer-hours to restore a proof after an implementation change as median/p75/p90 (PRD §60.4), baselined continuously through P0–P1 before the P2 gate activates.

The enforcement posture per program phase (`EL-COUNCIL-05` §1) — what is measured vs what is enforced stays explicit:

| Phase | Measurement posture |
|---|---|
| P0 Feasibility | Measure only. Absolute gates active (KPI-19; KPI-20 collection); baseline-pending gates hold at fail-closed PENDING; everything else accumulates baseline data |
| P1 MVP | Coverage and extraction gates activate at phase exits; business instruments (§94) online |
| P2 Production Pilot | Maintenance-cost gate (KPI-05) activates; SPC stop-the-line in force for the translator |
| P3 V1 | Economics gates/reviews (KPI-06 envelope, KPI-24 ROI review) |

**Precedent.** `EL-COUNCIL-05` §1 measurement-phases table, §4 KPI-05/07 rows, §9.1; @.agents/100-watts-s-humphrey.md (all four references carry the same discipline).

### MEAS-P3: Effort data is contemporaneous CI data — per commit, per engineer, never recall

**Grounding.** @.agents/100-watts-s-humphrey.md (PSP size/time/defect-injection logs; TSP scales the same data discipline to a team). `EL-COUNCIL-05` KPI-05 guard: "Hours from contemporaneous log + CI timer delta, **never recall** (ALCOA+ contemporaneous); breakage attribution automatic via provenance, not opinion." KPI-25 guard: "Minutes from CI timing events, never self-report."

**Mechanism.** Effort enters the system two ways, both mechanical: (a) CI emitters stamp wall-clock and breakage provenance onto the artifact that caused them (`metrics/lean-check.json` etc., emission-point contract §7.2); (b) humans file a short PSP-style log row *at event time* — the only manual measurement in the system, and the only one allowed to touch per-engineer identity, because repair effort is individual work. Everything dashboards consume is the merged, keyed `latest.json`; nothing is reconstructed after the fact.

The PSP log row is one committed YAML entry per breakage/repair event — small enough to actually be filed:

```yaml
# evidence/psp/2026-10-03-payment-window-repair.yaml  (filed the day of the repair)
event: proof-breakage-repair
date: 2026-10-03
engineer: <identity>
breaking_pr: <sha>            # the implementation change that invalidated the proof
obligation: <INV/BEH id>      # provenance-resolved, not opinion
repair_hours: 3.5             # logged at event time; CI lean-check delta corroborates
cause: contract-change        # implementation-drift | contract-change | proof-fragility | toolchain
notes: "retry-window parameter added; lemma restated over v2 bound"
```

The `cause` taxonomy is fixed (four values) so the monthly review can distinguish *our* proof fragility from legitimate contract evolution — the coupling question KPI-05 exists to answer.

Latency is on this list too, with a sign rule: **BDD-AP5** forbids performance/latency acceptance *inside scenarios* — "measured, not asserted (PRD §50) → KPI dashboards with thresholds." CI emits timing; the dashboard watches it; no scenario asserts a wall-clock bound, because an in-scenario timing assert makes the suite flaky and the flake erodes the evidence value of every green run (`EL-COUNCIL-07` SPD-B8). The same logic makes `pnpm bench` **not a gate** (qadi ADR-QD-034: "a timing threshold on a shared runner fails for reasons unrelated to the change under test") — benchmarks are tools for arguing about a regression via `vitest bench --compare`, and the bench sources stay type-checked so they cannot rot away from the API they measure (`../qadi/spec/process/definitions-of-done.md`, bench note).

**Precedent.** `EL-COUNCIL-05` §7.2 emission-point contract; BDD-AP5 (`EL-COUNCIL-04` appendix); qadi `definitions-of-done.md` bench note; @.agents/100-watts-s-humphrey.md.

### MEAS-P4: Report ranges over runs, not point claims from one run

**Grounding.** qadi CCR-QD-040 (`../qadi/spec/README.md`): the dispatch benchmark measured a `switch` at **1.6–2.4×** faster than a hoisted `Match` returning a closure and **3.5–7.7×** faster than `Match.value` rebuilt per call — end to end **2–4%** on a matcher-heavy policy, **under 1%** on a simple one. "Reported as ranges because absolute throughput on the development machine moves **~30% between runs** — a figure quoted to three significant figures from one laptop run is the evidence ADR-QD-025 replaced."

**Mechanism.** Any performance or throughput number published in a spec, ADR, or KPI carries: (a) the range over repeated runs, not a point; (b) the machine/runner context; (c) the delta-relevance claim (end-to-end vs micro). A single-run point claim is treated as the defect class ADR-QD-025 records, and review rejects it. Statistical aggregation (percentiles over rolling windows — KPI-07's p95 over 20 gated PRs) is the sanctioned alternative when a single number is operationally required.

**Precedent.** CCR-QD-040; ADR-QD-025 superseded evidence (referenced within CCR-QD-040); `EL-COUNCIL-05` KPI-07 (p95 over rolling 20).

### MEAS-P5: An aggregate score is the start of an investigation — classify every unit behind it

**Grounding.** qadi CCR-QD-037: instead of quoting the mutation score, all **157 survivors were read and classified**: **62 are `StringLiteral`** mutants in `reason` wording, "where surviving is correct"; 52 affect logic; **one was a real gap** — `fieldMatch` used `isObject(value) && …`, every existing test passed a non-object whose property was `undefined`, so `&&` and `||` agreed by accident, and `fieldMatch("length", gte(3))` on `"hello"` would read a property off a primitive (fixed, with a test shown to fail on the mutant and pass on real code); and two alarming-looking survivors were the **author's own reproduction errors** — the JSON report names the replacement text, not the node it replaced. A bare score would have hidden one real defect, miscounted correct-by-design survivors as failures, and buried two measurement errors. Relatedly, CCR-QD-075 records a reader who "reported a devtools-only score as the whole picture" because the gate table under-documented what `mutation` ran — aggregates lie when their denominator is unrecorded.

**Mechanism.** Score-bearing gates come with a classification duty: mutation survivors are individually read and either killed or escalated to an ADR finding, never ignored (`EL-COUNCIL-07` SPD-C1 #12; SPD-F4 promotes the shrunk-counterexample analog); inspection defects are classified by severity and type and counted (`EL-COUNCIL-06` §9); triage findings are deduped and attributed by an independent reviewer, with author self-claims excluded (KPI-13 guard) and double-blind attribution for translator defects (KPI-21 guard). @.agents/086-julien-verlaguet.md is the cultural anchor: Infer's triage culture asks *which reports matter* — classification, not accumulation, is the measurement act. Every aggregate report names its denominator (P-9 "one denominator per claim", `EL-COUNCIL-05` §9.5).

**Precedent.** CCR-QD-037; CCR-QD-075 step-17 note; ADR-QD-025; `EL-COUNCIL-06` §9 defect taxonomy; @.agents/086-julien-verlaguet.md.

### MEAS-P6: Failing-but-ungated states are recorded as dated snapshots — never left for someone to discover

**Grounding.** qadi, three reinforcing precedents:

1. **The dated snapshot.** `../qadi/spec/process/definitions-of-done.md:130-134`: `pnpm format:check` is not in `pnpm check`, and "as of **2026-09-08**, fails on **207 of 376 files** (a clean-checkout snapshot, not a gated number …), which is a pre-existing state nobody has decided about — **recorded here rather than left for someone to discover**." The count itself has a failure history: CCR-QD-121 records that earlier counts (147/169, then 113/169) "were a snapshot stated as evergreen" and **drifted twice before anyone dated them**; the fresh clean-checkout run reported 207/376 — a **~6× difference explained by whether gitignored `packages/*/lib` build output happens to be present**. The lesson is double: date the snapshot, and record what the number's denominator includes.
2. **The claimed-but-absent gate.** CCR-QD-035: **six documents claimed runnable examples were "type-checked in CI" and there is no CI** — plus a root README announcing "Phase 0 — scaffold … nothing here is stable yet" on a library with 459 tests and ten gates.
3. **The described-but-not-executed gate.** CCR-QD-075 (as `EL-COUNCIL-07` §1 quotes it): "a gate that is described but not executed is worse than no gate, because it is quoted as evidence" — and the same CCR's step-17 history shows the documented gate can also be *weaker* than the real one, which misled a reader about what a score covered.

**Mechanism.** `EL-COUNCIL-07` SPD-C2 adopts this as policy: CI is only as complete as `pnpm check`, so anything not in it (format, benchmarks) is "recorded as a standing gap in the DoD doc **with a dated count**, never left for someone to discover." SPD-C3 completes the honesty: each checker documents its own limits (qadi's traceability doc states it does not validate behavior ranges, `Covers` cells, or coverage percentages). Every unmeasured or ungated state we publish carries: the date, the command, the clean-checkout condition, and the denominator.

**Precedent.** qadi `definitions-of-done.md:130-134`; CCR-QD-121; CCR-QD-035; CCR-QD-075; `EL-COUNCIL-07` SPD-C2/C3.

### MEAS-P7: Coverage thresholds fail the run; the last percent is not chased

**Grounding.** qadi coverage policy (`../qadi/spec/process/definitions-of-done.md`, "Coverage policy"): "Thresholds are configured in `vitest.config.ts` and **fail the run**, rather than being reported for someone to notice." Core is held at 95% "because it is pure logic with no I/O and no untestable branches; the rest of the workspace at 90%." And: "Chasing the last few percent by testing trivia is discouraged. Where coverage highlights an uncovered branch, the first question is whether the branch should exist — twice during initial implementation the answer was no, and the code was simplified rather than tested."

**Mechanism.** Thresholds are enforced (gate), advisory percentages are watched (dashboard), and an uncovered branch triggers a *design* question before a *test-writing* task. `EL-COUNCIL-05` P-6 adds the non-conflation rule: invariant coverage (KPI-01), proof coverage (KPI-02), and semantic code coverage (KPI-04) are distinct KPIs; "90% proof coverage with low code coverage may be entirely correct" (PRD §59); KPI-04 "MUST NOT be reported without KPI-01/KPI-02". A percentage is never quoted without naming identified vs selected vs supported-subset denominators.

**Precedent.** qadi `definitions-of-done.md` coverage policy; `EL-COUNCIL-05` P-6, §9.5, KPI-01/02/04 rows.

### MEAS-P8: Control the process from defect data — SPC signals, not tampering

**Grounding.** @.agents/095-w-edwards-deming.md: measure the verification *process*; separate common cause from special cause so the team "reacts to signals, not noise — and does not 'improve' a stable process by tampering with it" (`EL-COUNCIL-05` §6). Fagan supplies the defect stream: `EL-COUNCIL-06` §9 logs severity- and type-classified defects per inspection with `defect_density` (defects/KLOC) that "feeds KPI trend" — and rising density on `critical` triggers an authoring-quality CAPA (`EL-COUNCIL-07` §12; GXP-FM-03 feed).

**Mechanism.** Chart selection is fixed (u-chart for translator defects per 50-target batch; p-charts for proof-breakage incidence and defect escape); limits use CL ± 3σ with Nelson/Western-Electric signals R1/R2/R3; **limits are frozen for the phase** and recomputed only at phase boundaries with ≥ 10 fresh batches/weeks. Two asymmetries are load-bearing: an R1 breach on the translator u-chart blocks tool releases and stops the line (KPI-C5) until cause is found; and a *downward* R2 run is also a signal — "a genuine improvement must be understood (which change caused it?) and only then becomes the new baseline at the next phase boundary — never silently retargeted mid-phase" (Basili discipline). Reviews: weekly metric review (metrics not people), monthly SPC review, phase-exit QA gate pack.

**Precedent.** `EL-COUNCIL-05` §6 (charts, limits, signals, examples), §2 ritual table; `EL-COUNCIL-06` §9; @.agents/095-w-edwards-deming.md.

### MEAS-P9: Economics from real data — cost per verified invariant and risk-adjusted ROI

**Grounding.** @.agents/097-barry-w-boehm.md: verification effort is dominated by a few program properties (the empirical basis for risk-based selection), and the value case is risk-adjusted economics. PRD §60.5 fixes the central metric; `EL-COUNCIL-05` KPI-06: "total verification engineering cost (audited timesheet codes) ÷ count of successfully verified critical invariants", guard: "Cost codes audited quarterly; verified count taken from the axiom audit, **not self-report**." KPI-24: ROI = (Expected Benefit − Program Cost) ÷ Program Cost with Expected Risk Exposure = P(failure) × impact (PRD §64–65).

**Mechanism.** Cost data accrues as actuals (P0 pilot actuals → envelope ratified at P1 exit → trend downward); the §65 worked example (€100,000 exposure vs €60,000 cost) is "illustrative only, never cited as a forecast" (`EL-COUNCIL-05` §9.8); every ROI assumption lives in a register with owner and review date; KPI-G5 makes the economics a milestone review gate with CAPA for deviations. Fagan prep/meeting hours (`EL-COUNCIL-06` §9 metrics block) and authoring hours per component spec (`EL-COUNCIL-07` §12) feed the same audited cost codes.

**Precedent.** `EL-COUNCIL-05` KPI-06/24 rows, §9.8; `EL-COUNCIL-06` §9; PRD §60.5, §64–65; @.agents/097-barry-w-boehm.md.

### MEAS-P10: Run the experience factory — package what worked, reuse it, and measure the reuse

**Grounding.** @.agents/096-victor-r-basili.md: the Experience Factory institutionalizes learning loops — "Effect Lean's growing library of proven invariant patterns and per-project evidence should be run as an experience factory." `EL-COUNCIL-05` §2 ritual table: "Experience-factory packaging — quarterly — owner 096-basili — reusable invariant/proof patterns promoted to `Contracts/`."

**Mechanism.** Four feeds converge quarterly: (1) invariant patterns that survived PBT/mutation/proof without weakening are promoted into `Contracts/` (versioned per §117, gated by GXP-FI-04); (2) recurring inspection defects become checklist items — the mechanism `EL-COUNCIL-06` §8's CAPA YAML shows end to end (`preventiveAction.inspectionChecklist: "add ordering hazard item to GXP-FI-02 checklist"` with an `effectivenessCheck` of clean runs); (3) proof tactics with high auto-discharge rates (KPI-17) join the standard battery; (4) packaging decisions are themselves measured — the promotion counts and post-promotion defect rates appear at the next catalog revision, closing the loop. CAPA effectiveness is measured, not assumed: the record commits to N clean CI runs and merged PRs as its own evidence.

**Precedent.** `EL-COUNCIL-05` §2 (experience-factory ritual), KPI-17; `EL-COUNCIL-06` §8 CAPA record, §9 checklists; GXP-FI-04; @.agents/096-victor-r-basili.md.

### MEAS-P11: The anti-catalog — what we deliberately do NOT measure

**Grounding.** The refusal list is as normative as the catalog, and every entry has a precedent:

| Not measured | Why not | Source |
|---|---|---|
| Number of proofs, number of lemmas, LOC proven, star counts | Vanity metrics; PRD §61: what matters is evidence per verification effort. Rejected at quarterly revision if proposed | `EL-COUNCIL-05` P-4, §9.2 |
| In-scenario latency/timing asserts | Non-deterministic; a gate that flakes erodes the evidence value of every green run. Measured on dashboards instead (BDD-AP5) | `EL-COUNCIL-04` BDD-AP5; `EL-COUNCIL-05` KPI-07 source note; SPD-B8 |
| Single-run throughput point claims | Absolute throughput moves ~30% between runs; 3-significant-figure claims are the superseded evidence class | qadi CCR-QD-040 |
| Bare mutation/coverage scores without classification | The score hides correct-by-design survivors, real gaps, and repro errors alike | qadi CCR-QD-037 |
| Individual performance ratings from KPI data | "KPI data is used for process capability and design decisions, never for individual performance ratings — fear is the #1 metric-gaming driver" (P-3) | `EL-COUNCIL-05` P-3; @.agents/095-w-edwards-deming.md |
| A numeric quota on ambiguity exposure | "A quota manufactures ambiguity" — the log grows or it doesn't | `EL-COUNCIL-05` KPI-16 guard |
| The last coverage percent via trivia tests | Twice in qadi the uncovered branch should not exist; the code was simplified, not tested | qadi coverage policy |
| Optimizing any single DORA metric | Guardrails, not targets; joint review only (§63 [E14]) | `EL-COUNCIL-05` P-7, KPI-G6 |
| Timing thresholds as merge gates | A shared-runner timing gate fails for reasons unrelated to the change; benchmarks argue regressions, they don't gate | qadi ADR-QD-034 note |
| Proof-count inflation via sorryAx | Only sorryAx-free, register-listed invariants count (no proof-for-proof's-sake) | `EL-COUNCIL-05` KPI-02/19 guards |

**Mechanism.** The anti-catalog lives beside the KPI catalog and is reviewed at the same quarterly revision; a metric may move *from* the catalog *into* the anti-catalog (deletion per MEAS-P1) and the deletion is minuted.

**Precedent.** As tabled; @.agents/086-julien-verlaguet.md supplies the meta-rule (triage: not everything countable is worth counting).

## 3. Machine enforcement

| # | Enforcement | What it guarantees | Source |
|---|---|---|---|
| 1 | `gate-check merge` on every PR over `.reports/data/kpis.json` `.gates` registry | Any FAIL blocks merge; **fail-closed**: missing data, unknown operator, or un-ratified (non-numeric) threshold ⇒ FAIL/PENDING, never pass | `EL-COUNCIL-05` §5.3 |
| 2 | Merge gates KPI-C1 (axiom audit = 0), KPI-C2 (wall-time p95, PENDING until ratified), KPI-C3 (extraction on changed targets, min denominator 5), KPI-C4 (proof-regression count = 0), KPI-C5 (SPC signal = none on tool release) | Soundness, CI capacity, extraction regressions, proof loss, and statistical control enforced per-commit | `EL-COUNCIL-05` §5.1 |
| 3 | Phase gates KPI-G1..G6 evaluated by `gate-check phase` + QA sign-off; waiver = documented deviation + CAPA + signature, archived into the §58 evidence pack | Baseline-dependent gates cannot be silently passed; deviations are audit findings | `EL-COUNCIL-05` §5.1, deviation policy |
| 4 | Emission-point contract: every CI job emits its metrics JSON (extract, lean-check, axiom-audit, diffstat, dora-collector, coverage-census, traceability-matrix, …); dashboard reads verdict artifacts, **never recomputes client-side** | Measurement is attributable and contemporaneous (ALCOA+); gate status cannot be hand-edited | `EL-COUNCIL-05` §7.2–7.3 |
| 5 | `spc-rollup` computes CL/UCL/LCL and R1/R2/R3 signals per chart; limits frozen per phase | Process control is mechanical; retargeting mid-phase is impossible without a catalog revision | `EL-COUNCIL-05` §6 |
| 6 | Gate verdict archived to `metrics/gate-verdict.json` — itself ALCOA+ evidence | The gate's own decision is evidence, quotable like any other record | `EL-COUNCIL-05` §5.3 notes |
| 7 | Guard columns in the catalog (denominator frozen, sorry-free cross-check, skipped-files counter printed in verdicts, double-blind attribution) | Anti-gaming is part of the metric definition, not a review hope | `EL-COUNCIL-05` §4 guard column, §9.4 |
| 8 | Inspection YAML metrics block (loc, prep/meeting hours, defects major/minor, defect_density) committed with the evidence | Fagan data lands as structured records that feed the KPI trend mechanically | `EL-COUNCIL-06` §9 |
| 9 | Doc gates with wall-clock budget: doc gates > 10% of `pnpm check` CI wall-clock ⇒ optimize or split; millisecond-cheap doc gates ordered before slow suites | The measurement of the gate system is itself a standing metric | `EL-COUNCIL-07` §6, §12 |
| 10 | What cannot be scripted is owned: range-reporting (MEAS-P4), classification duty (MEAS-P5), dated-snapshot duty (MEAS-P6) are checklist and review-gate duties of the named metric owner | Honesty rules that resist automation are enforced by process with named owners, and said so plainly (SPD-C3 spirit) | `EL-COUNCIL-05` §9.4; this document |

The deliberate honest gap: nothing here mechanically forces a human to *write ranges* or *read survivors* — those are review-enforced duties with named owners (MEAS-P5/P6), because a fake checker for them would be a described-but-not-executed gate (CCR-QD-075's exact failure mode).

The review ritual that operates the enforcement (cadence and owners are fixed — `EL-COUNCIL-05` §2):

| Ritual | Cadence | Owner | Output |
|---|---|---|---|
| Metric review (20 min — metrics, not people) | Weekly | Humphrey role | Anomalies → actions; no retargeting |
| SPC control-chart review | Monthly | Deming role | Common/special-cause verdicts; stop-the-line decisions |
| Phase-exit quality gate review | Phase exit | QA + Butler role | Signed gate pack into the §58 verification report |
| KPI catalog revision (`kpis.json` versioned bump) | Quarterly | Basili role | Ratified baselines/targets; metrics added or deleted via GQM |
| Experience-factory packaging | Quarterly | Basili role | Reusable invariant/proof patterns promoted to `Contracts/` |

"No retargeting" in the weekly row is the Deming rule made procedural: a weekly meeting may act on a signal, never move a threshold — thresholds move only at the quarterly revision, with ≥ 4 weeks / ≥ 30 data points of evidence (MEAS-P2).

## 4. Artifacts produced

| Artifact | Produced by | Consumed by |
|---|---|---|
| `.reports/data/kpis.json` (schema v2: `kpis[]` + `.gates` registry) | quarterly catalog revision | `gate-check`, dashboard, traceability matrix |
| `metrics/latest.json` + weekly `metrics/history-YYYY-Www.json` | CI emitters + weekly rollup | dashboard trend lines, SPC charts |
| `metrics/gate-verdict.json`, `metrics/spc.json` | `gate-check`, `spc-rollup` | merge decision, phase gate packs, §58 report |
| `inspections/*.yaml` (Fagan records with metrics block) | GXP-FI-00..04 inspections | KPI trend, CAPA, experience-factory feed |
| PSP effort log rows (contemporaneous, per breakage/repair event) | engineers at event time | KPI-05 median/p75/p90, monthly review |
| Dated standing-gap notes in the process DoD doc | whoever records an ungated failing state (MEAS-P6) | auditors, roadmap decisions, next quarterly revision |
| Quarterly catalog revision minutes (metrics added/deleted, baselines ratified) | Basili-role review | kpis.json bump; the deletion record for anti-catalog moves |
| Experience-factory package entries (`Contracts/` promotions, checklist additions, battery additions) | quarterly packaging ritual | all later specs/proofs/inspections |
| Dashboard (static render of verdict + history artifacts) | CI | weekly review, phase-exit review, PRD §108 |

Templates: KPI catalog entry and inspection YAML follow `../20-appendices/templates.md`; metric-to-evidence links register in `../20-appendices/evidence-catalog.md`; the checkers referenced (gate-check, spc-rollup, coverage-census) join `../20-appendices/checker-catalog.md`.

## 5. Failure modes

| Failure | Real precedent | Preventing practice |
|---|---|---|
| Quoting a bare mutation score; missing the one real survivor | CCR-QD-037: bare score would have hidden the `fieldMatch` gap, 62 correct-by-design `StringLiteral` survivors, and 2 reproduction errors | MEAS-P5 |
| A reader citing a score whose denominator was unrecorded | CCR-QD-075: reader reported a devtools-only mutation score as the whole picture because the gate table under-documented `mutation` | MEAS-P5 (name the denominator), MEAS-P6 |
| 3-significant-figure performance claim from one run | CCR-QD-040: throughput moves ~30% between runs; ADR-QD-025's point claim was replaced by ranges | MEAS-P4 |
| Undated ungated-state count drifting silently | CCR-QD-121: format:check counts (147/169 → 113/169 → 207/376, ~6× swing from gitignored `lib/` presence) drifted twice before being dated 2026-09-08 | MEAS-P6 |
| Documents claiming a gate or CI exists when it does not | CCR-QD-035: six docs claimed "type-checked in CI" with no CI; README said "scaffold" over 459 tests | MEAS-P6; `../change-control.md` CCR correction duty |
| A gate described but not executed, later quoted as evidence | CCR-QD-075 (via `EL-COUNCIL-07` §1): "worse than no gate, because it is quoted as evidence" | §3 enforcement rows 1–3 (fail-closed, archived verdicts) |
| Improvement claimed without a baseline | Humphrey: proof-maintenance cost must be measured before reduced; `EL-COUNCIL-05` P-1 | MEAS-P2 (fail-closed PENDING gates) |
| Effort reconstructed from memory at review time | KPI-05 guard: "never recall (ALCOA+ contemporaneous)" | MEAS-P3 |
| Tampering with a stable process; silent mid-phase retargeting | Deming via `EL-COUNCIL-05` §6.2: downward R2 is a signal to investigate, baseline resets only at phase boundaries | MEAS-P8 |
| Coverage percent chased with trivia tests | qadi coverage policy: twice the branch was deleted instead | MEAS-P7 |
| Timing asserts inside scenarios making suites flaky | BDD-AP5; SPD-B8 flake rationale | MEAS-P3, MEAS-P11 |
| Metric data used to rate individuals → gaming | Deming via P-3: "fear is the #1 metric-gaming driver" | MEAS-P11 (anti-catalog), P-3 |
| Self-reported verified-invariant counts inflating economics | KPI-06 guard: counts from the axiom audit, not self-report | MEAS-P9 |
| A quota on ambiguity findings manufacturing noise | KPI-16 guard: "a quota manufactures ambiguity" | MEAS-P11 |
| Vanity metrics creeping into reports | PRD §61 ban; P-4 | MEAS-P1 (GQM or delete), MEAS-P11 |

## 6. Stage exit criteria

Measurement-specific exits (the stage gates themselves live in the stage documents and `../00-process-model/README.md`):

| When | Exit criterion |
|---|---|
| Any stage's artifacts merged | Every new metric proposed in that stage has a GQM row in the table above or is rejected (MEAS-P1); every number quoted in the stage's docs names denominator, date, and (for performance) a range (MEAS-P4/P6) |
| Stage 03 (spec validation) exit | Inspection YAMLs complete with metrics blocks; density trend updated; CAPA opened if `critical` density is rising (MEAS-P8) |
| Stage 04 (behavior testing) exit | Mutation survivors classified per config (killed / ADR finding / correct-by-design), not a bare score (MEAS-P5); coverage thresholds were enforced by the run, not reported (MEAS-P7) |
| Stage 05 (implementation) exit | Effort data landed contemporaneously (CI emitters green, PSP rows filed at event time); no in-scenario timing assert entered the suite (MEAS-P3, BDD-AP5) |
| Phase exit (DP gates) | `gate-check phase` pack archived with QA signature; baseline-pending gates show fail-closed PENDING rather than invented numbers (MEAS-P2); waiver count with CAPA links reported |
| Quarterly | Catalog revision held: metrics without GQM deleted, baselines ratified on ≥ 4 weeks / ≥ 30 points, anti-catalog revisited, experience-factory packaging landed (MEAS-P1/P2/P10) |
| Any time an ungated failing state is found | Dated snapshot recorded in the process DoD doc the same day (command, clean-checkout condition, denominator, date) — never deferred (MEAS-P6) |
| Rollout DP-0 close (authoring scaffold) | `kpis.json` exists with the `.gates` registry; `gate-check` runs fail-closed; the four zero-toolchain doc gates emit catch counts; the anti-catalog is recorded in the process DoD doc; gate wall-clock share of `pnpm check` is being measured (baseline for the 10% rule) |
| Rollout DP-2 close (pilot) | Inspection metrics flowing into the KPI dashboard (`EL-COUNCIL-07` §11); first dated-snapshot review: every standing gap in the DoD doc re-verified and re-dated within the last quarter |

## 7. Evidence index

| Claim | Source (read 2026-09-22) |
|---|---|
| 25-KPI catalog, GQM tree G1–G5, gates KPI-C1..C5/KPI-G1..G6, principles P-1..P-7, rituals, SPC method, pipeline, kpis.json contract | `.reports/council/05-kpis-metrics.md` §1–§10 |
| KPI-05 contemporaneous-log guard; KPI-06 axiom-audit-count guard; KPI-07 PENDING semantics; KPI-16 no-quota guard; §65 illustrative-only rule | `.reports/council/05-kpis-metrics.md` §4, §9.8 |
| BDD-AP5 "measured, not asserted (PRD §50) → KPI dashboards" | `.reports/council/04-bdd-strategy.md` appendix (BDD-AP5 row) |
| Fagan gates GXP-FI-00..04, defect severity/type taxonomy, metrics block incl. `defect_density` "feeds KPI trend", no self-inspection | `.reports/council/06-gxp-assurance.md` §9 |
| CAPA record with `inspectionChecklist` preventive action and `effectivenessCheck` | `.reports/council/06-gxp-assurance.md` §8 |
| SPD-P10 (doc system measures itself); §12 doc-system GQM table (gate catches, inspection density, binding coverage, example-compile rate, spec churn, authoring cost + 10% wall-clock rule, AP5 note) | `.reports/council/07-specs-docs-authoring.md` §2, §12 |
| SPD-C2 (standing gaps recorded with dated count); SPD-C3 (checkers document their limits); SPD-B8 (flake erodes evidence value) | `.reports/council/07-specs-docs-authoring.md` §6, §7 |
| Benchmark ranges 1.6–2.4× / 3.5–7.7× / 2–4% / <1%; ~30% run-to-run drift; "three significant figures from one laptop run is the evidence ADR-QD-025 replaced" | `../qadi/spec/README.md` CCR-QD-040 row |
| 157 survivors read: 62 `StringLiteral` (surviving correct), 52 logic, 1 real gap (`fieldMatch` `isObject &&`), 2 reproduction errors | `../qadi/spec/README.md` CCR-QD-037 row |
| Six docs claimed "type-checked in CI" with no CI; stale "Phase 0" README over 459 tests and ten gates | `../qadi/spec/README.md` CCR-QD-035 row |
| Described-not-executed gate "quoted as evidence"; step 17 untabled since CCR-QD-067; reader mistook devtools-only score for whole picture | `../qadi/spec/README.md` CCR-QD-075 row; `../qadi/spec/process/definitions-of-done.md` step-17 note |
| Dated 207/376 format:check snapshot ("recorded here rather than left for someone to discover"); counts drifted twice (147/169, 113/169; ~6× from gitignored `packages/*/lib`); snapshot is "not a gated number" | `../qadi/spec/process/definitions-of-done.md:130-134`; `../qadi/spec/README.md` CCR-QD-121 row |
| Coverage thresholds fail the run; 95% core / 90% workspace; last-percent chasing discouraged (twice: branch deleted) | `../qadi/spec/process/definitions-of-done.md` "Coverage policy" |
| `pnpm bench` not a gate; shared-runner timing rationale; `vitest bench --compare`; bench sources type-checked | `../qadi/spec/process/definitions-of-done.md` bench note (ADR-QD-034) |
| SPC foundations, anti-gaming, measure process not people | `@.agents/095-w-edwards-deming.md` |
| GQM derivation; experience factory packaging of proven patterns | `@.agents/096-victor-r-basili.md` |
| Cost drivers, risk exposure P×impact, economics of verification | `@.agents/097-barry-w-boehm.md` |
| PSP measurement framework (size/time/defect rates); measurement precedes improvement; TSP team data discipline | `@.agents/100-watts-s-humphrey.md` |
| Triage culture: which reports matter | `@.agents/086-julien-verlaguet.md` |
| Coverage non-conflation, KPI framework anchors (§59–61, §60.4/60.5, §64–65, §107–110) | PRD body numbering per `EL-COUNCIL-05` §10 traceability map |
