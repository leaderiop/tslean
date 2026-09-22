# Effect Lean — Development Plan (Council Draft)

> **Document ID:** EFFECTLEAN-COUNCIL-01 · **Version:** 0.2-baseline · **Date:** 2026-09-22 · **Status:** Baseline (post GXP-FI-02 inspection; records in .reports/review/)

## Contributors

| Persona | File | Rationale for inclusion in this plan |
| --- | --- | --- |
| Barry W. Boehm | @.agents/097-barry-w-boehm.md | Spiral, risk-driven phase structure; risk exposure = probability × impact; cost-per-verified-invariant economics anchor the gate decisions (§7 G5, §60.5). |
| Watts S. Humphrey | @.agents/100-watts-s-humphrey.md | PSP/TSP measurement discipline: per-engineer proof-effort and defect logging, team role launches per phase (§60.4 proof-maintenance cost). |
| Victor R. Basili | @.agents/096-victor-r-basili.md | GQM derivation of the plan's measurement system and experience-factory learning loops at each gate (§60 KPI framework). |
| W. Edwards Deming | @.agents/095-w-edwards-deming.md | Quality built into the process, SPC on translator/proof-failure trends, anti-gaming paired metrics for all gates (§60, §42). |
| John Rushby | @.agents/090-john-rushby.md | Evidence-pack structure for gate reviews: assumption registers, verification reports auditable for certification credit (§58 report, §57 TCB). |
| Darren Cofer | @.agents/093-darren-cofer.md | DO-333-style evidence taxonomy (goals, assumptions, traceability) and independent-review discipline for tool trust (§42, §56, §57). |
| Constance Heitmeyer | @.agents/091-constance-heitmeyer.md | SCR-style requirements-to-model traceability gate criteria; critical invariants identified independently of the tool team where possible, with register ownership by the business as this plan's own strengthening (§32, §42, §93.2). |
| Sebastian Ullrich | @.agents/028-sebastian-ullrich.md | Pinned Lean toolchains, reproducible builds, LSP/IDE workstream feasibility (§36 LB-002/007, §52). |
| Anne Baanen | @.agents/033-anne-baanen.md | Generated-tree vs. proof-tree separation, Lean upgrade/migration strategy for generated code stability (§36 LB-005/006, §52). |
| Ricky W. Butler | @.agents/092-ricky-w-butler.md | Reusable verified Contracts/ library as reviewed, versioned artifact; honest cost/limitations calibration (§58, §59). |

---

## 1. Scope Summary and Non-Goals

### 1.1 Scope statements

| ID | Scope statement | PRD anchor |
| --- | --- | --- |
| DP-S1 | Machine-checked proofs of critical business invariants (money conservation, non-negative balances, authorization, idempotency, state transitions, resource lifecycle, protocol correctness) over a deliberately constrained TS/Effect subset. | §7 G1, §18.1 |
| DP-S2 | No application rewrite: TypeScript/Effect stays the production system; Lean is the verification backend. | §7 G2 |
| DP-S3 | Generated models preserve Effect concepts (Effect.gen, typed errors, Context.Service, Layer) rather than flattening to arbitrary JavaScript semantics. | §7 G3, §18.1 |
| DP-S4 | Verification integrates with ordinary development: Git, pull requests, CI, incremental changes, reproducible generation, IDE navigation. | §7 G4 |
| DP-S5 | Cost measurement (proof effort, proof maintenance, extraction success, verification time, proof coverage, developer friction) is built in from Phase 0, not retrofitted. | §7 G5, §7 G6 |
| DP-S6 | Evidence deliverables are GxP-grade: every proof report states verified property, model, assumptions, external contracts, excluded behavior (P4), and is reproducible from repo + pinned toolchain (P5). | §17 P4, §17 P5, §90 R5 |

Governing design principles carried through all phases (§17): P1 formalize the invariant, not the implementation; P2 unsupported behavior must produce diagnostics, never silent approximation; P3 generated code is disposable and separated (`proof/Generated/`, `Spec/`, `Proof/`, `Contracts/`); P4 every proof exposes assumptions; P5 proofs reproducible in CI; P6 testing remains mandatory alongside verification.

### 1.2 Explicit non-goals

| ID | Non-goal | Consequence for this plan | PRD anchor |
| --- | --- | --- | --- |
| DP-NG1 | Arbitrary JavaScript verification | No WBS item attempts general JS semantics; unsupported runtime behavior is rejected with diagnostics (EL-class codes). | §9.1, §17 P2 |
| DP-NG2 | Full browser/runtime verification (DOM, event loops, arbitrary third-party JS) | Excluded from MVP and V1 WBS; candidates only as contracts/abstractions. | §9.2 |
| DP-NG3 | Automatic proof of all programs | No promise of complete automation; human-authored specs/proofs are planned work items, not failures. | §9.3 |
| DP-NG4 | Replacement for integration testing | No WBS item claims Stripe/Postgres/network behavior is proven; external systems enter only as explicit contracts. | §9.4, §17 P6 |
| DP-NG5 | Replacement for security testing | Pentest, dependency scanning, infra security remain separate validation layers outside this plan. | §9.5 |
| DP-NG6 | Broad Effect feature coverage | Sequential, restricted subset growth only; §74 future-research items (fibers, concurrency, streams, scheduling) are parked, never committed to a phase. | §90 R2, §74 |
| DP-NG7 | Productization on demonstration evidence | No Phase 3 start without Gate G3 data; §72 explicitly forbids productizing on successful demos alone. | §72, §93.12 |

### 1.3 Stop conditions (global)

Per §95, the program terminates or pivots if evidence shows: formalization cost consistently exceeds plausible benefit; proofs too brittle to maintain; semantic correspondence untrustworthy for intended claims; unacceptable developer/CI friction; clients do not value the assurance; or the useful subset is too small for realistic critical workflows. These are checked explicitly at every gate; per §96, decreasing cost per invariant with reuse and emerging reusable domain libraries are the go-forward signals.

---

## 2. Phase-Gate Model Overview

The plan follows a Boehm-style spiral: each phase is a risk-retirement loop (which invariants, which proofs, which risk retired), wrapped in GAMP 5-style lifecycle discipline — Phase 0 ≈ concept/feasibility, Phase 1 ≈ project-stage build with verification, Phase 2 ≈ operational qualification in a real environment (pilot as PQ), Phase 3 ≈ productization. Gates are documented reviews over evidence packs assembled under ALCOA+ discipline (attributable, legible, contemporaneous, original, accurate, complete, consistent, enduring, available). No gate passes on demonstration alone.

```mermaid
flowchart TD
    K["Kickoff: planning baseline DP-G0"] --> P0["Phase 0 - Feasibility (2-4 wks, PRD 70)"]
    P0 --> G1{"Gate G1 - Go/No-Go (PRD 91)"}
    G1 -->|"No-Go: record failure evidence (PRD 95)"| NG["Stop or pivot; archive evidence pack"]
    G1 -->|"Go"| P1["Phase 1 - MVP (6-10 wks, PRD 71)"]
    P1 --> G2{"Gate G2 - MVP acceptance (PRD 92)"}
    G2 -->|"Fix or iterate"| P1
    G2 -->|"Pass"| P2["Phase 2 - Production Pilot (8-12 wks, PRD 72)"]
    P2 --> G3{"Gate G3 - Productization decision (PRD 93-94)"}
    G3 -->|"No-Go: no demand despite tech (R8)"| NG
    G3 -->|"Go"| P3["Phase 3 - V1 (PRD 73)"]
    P3 --> G4{"Gate G4 - V1 release review"}
    G4 -->|"Conditional pass"| P3
    G4 -->|"Pass"| R["V1 released; operate and measure (G5)"]
```

Gate IDs: DP-G0 planning baseline · DP-G1 feasibility go/no-go · DP-G2 MVP acceptance · DP-G3 pilot/productization decision · DP-G4 V1 release. Gate evidence requirements are defined per phase below and consolidated in §10.

---

## 3. Phase 0 — Feasibility Study (DP-G1)

**Indicative duration:** 2–4 weeks (§70).

### 3.1 Objectives

1. Determine whether Effect extraction is technically feasible on representative code (§70).
2. Select the supported subset empirically — driven by which invariants matter (P1), not by feature completeness.
3. Establish that generated Lean is maintainable: one proof survives one controlled refactor.
4. Establish expected proof effort as the first data point for the cost model (§7 G5, §60.5).
5. Understand and document technical limitations and the trust boundary before any scale-up (§57, §91.8).

### 3.2 Work breakdown structure

| ID | Work package | Output / evidence | Owner persona | Depends on |
| --- | --- | --- | --- | --- |
| DP-F01 | Corpus selection: 3–5 representative Effect programs spanning G1 invariant classes | corpus manifest with selection rationale and business-risk justification | Architect/product lead | — |
| DP-F02 | TypeScript extractor prototype over Compiler API (subset only, §76 TS skills) | extractor prototype; parse + type-resolution report | Senior TS/Effect engineer | DP-F01 |
| DP-F03 | Minimal Effect IR: small, versioned, serializable | IR schema + serialized examples for corpus | Senior TS/Effect engineer | DP-F02 |
| DP-F04 | Minimal Lean backend: IR → Lean lowering | backend emitting compilable modules | Lean/FM engineer | DP-F03 |
| DP-F05 | Lean core stub: minimal `EffectLean.Core/Result/Effect/Context` encodings in mathlib-idiomatic style | compilable Lean library stub | Lean/FM engineer | DP-F04 |
| DP-F06 | One end-to-end meaningful business invariant proof, with source-to-proof traceability | proof artifact + traceability record (§91.6, §91.7) | Lean/FM engineer | DP-F05 |
| DP-F07 | Explicit rejection path: unsupported constructs produce source-level EL diagnostics (P2) | negative examples + diagnostic log (§91.8) | Senior TS/Effect engineer | DP-F02 |
| DP-F08 | Controlled-refactor trial: proof survives one refactor; restoration time recorded | refactor journal with breakage/repair minutes (§91.10) | Lean/FM engineer | DP-F06 |
| DP-F09 | Reproducible build: pinned Lean toolchain, deterministic regeneration (P5, §52) | lockfile + regeneration hash evidence (§91.11) | Lean/FM engineer | DP-F06 |
| DP-F10 | KPI baseline instrumentation: PSP-style effort logging hooks + draft GQM tree | baseline metrics pack; initial KPI definitions | Architect (Humphrey/Basili discipline) | DP-F06 |
| DP-F11 | Limitations and trust-boundary memo: what is verified, what is assumed, what is excluded | memo + assumption register v0 (§57, §58) | Lean/FM lead + architect | DP-F07 |
| DP-F12 | Gate G1 evidence pack assembly and go/no-go review | Gate G1 pack mapping all §91 criteria 1–14 to artifacts | Architect/product lead | DP-F01…DP-F11 |

### 3.3 Entry criteria

| ID | Criterion |
| --- | --- |
| DP-E01 | Corpus of 3–5 programs approved by the architect, each with a stated business-risk justification. |
| DP-E02 | Both engineers (§75) staffed and toolchain access confirmed (Lean + Node/Effect versions pinned). |
| DP-E03 | Phase-0 measurement plan (DP-F10 draft) agreed — no work starts unmeasured (Humphrey: measurement precedes improvement). |

### 3.4 Exit criteria and gate (DP-G1)

Gate G1 proceeds only when all four §70 conditions hold: representative Effect programs extract AND meaningful invariants prove AND the proof workflow is maintainable AND technical limitations are understood. Evidence = §91 criteria 1–14 (technical 1–8, engineering 9–11, business 12–14), each mapped to an artifact in the pack. A No-Go must record which §95 stop condition fired, with evidence — a failed feasibility study that is honestly documented is a valid program outcome (Boehm: cheap risk retirement early).

**Deliverables (§70):** working TypeScript extractor prototype · small Effect IR · minimal Lean backend · 3–5 examples · one end-to-end proof · initial KPI baseline.

---

## 4. Phase 1 — MVP (DP-G2)

**Indicative duration:** 6–10 weeks (§71).

### 4.1 Objectives

1. Deliver the `effect-lean` CLI and pipeline (extract → IR → Lean → check → report) over the §71 supported surface: `Effect.succeed/fail/map/flatMap/gen/catch*`, `Context.Service`, basic Layer/provide, basic branching, records, unions, pure/sequential workflows, external contracts.
2. Meet the §92 acceptance thresholds: ≥90% extraction success on the explicitly supported subset; ≥90% proof completion for selected pilot invariants; deterministic output; source-level diagnostics; CI integration; version-pinned Lean build.
3. Make the economics visible from day one: proof-maintenance effort measured per change (R3 mitigation is measurement, §90 R3).
4. Produce the documentation core (§79), with the supported-subset document as the priority artifact.

### 4.2 Work breakdown structure

| ID | Work package | Output / evidence | Owner persona | Depends on |
| --- | --- | --- | --- | --- |
| DP-M01 | Normative supported-TS-subset specification (§18.1), written as checkable rules | Supported TypeScript Subset doc v1 (§79) | Architect (Heitmeyer spec discipline) | DP-G1 |
| DP-M02 | Effect API recognition layer with version-gated adapters (R6 mitigation) | adapter matrix per Effect version; pin policy | Senior TS/Effect engineer | DP-M01 |
| DP-M03 | Extractor hardening to ≥90% extraction success on supported subset (§92) | weekly extraction dashboards [KPI-res-01] | Senior TS/Effect engineer | DP-M02 |
| DP-M04 | Effect IR v1: deterministic serialization, golden fixtures | IR format spec + golden corpus (§92 determinism) | Senior TS/Effect engineer | DP-M03 |
| DP-M05 | Lean core library: `EffectLean.{Core,Result,Effect,Context,State,Spec,Tactics}` per §77 | Lean modules with unit proofs, mathlib-style conventions | Lean/FM engineer | DP-M04 |
| DP-M06 | Lowering with full source mapping: every generated theorem traces to a source span | mapping tables + CI consistency check (§91.7 scale-up; §32) | Lean/FM engineer | DP-M05 |
| DP-M07 | `effect-lean` CLI: extract / check / report commands | CLI + usage docs (§71) | Senior TS/Effect engineer | DP-M04 |
| DP-M08 | Verification report generator: mandatory P4 fields (verified property, assumptions, external contracts, excluded behavior, model/toolchain/revision) | report schema + samples (§17 P4, §90 R5) | Lean/FM engineer + architect | DP-M06 |
| DP-M09 | External contract layer: Stripe/Postgres-style contracts as reviewed, versioned `Contracts/` artifacts | Contracts library v0 + Contract Guide (§59, §71) | Lean/FM engineer (Butler library discipline) | DP-M05 |
| DP-M10 | CI integration: version-pinned Lean build, caching, modular proofs, parallel jobs (R7 mitigation) | pipeline + measured CI time [KPI-res-04] [KPI-res-13] | DevOps/CI engineer (shared) | DP-M06 |
| DP-M11 | Golden test suite + negative test suite (§92) | suites with pass evidence in Gate G2 pack | QA/test engineer | DP-M04, DP-M07 |
| DP-M12 | Specification workflow: Effect-native spec authoring guide | Specification Guide (§79) | Architect + Lean/FM engineer | DP-M05 |
| DP-M13 | Proof-maintenance instrumentation: per-commit proof breakage + restoration logging (PSP-style) | maintenance dashboard [KPI-res-03] | DevOps + architect (Humphrey) | DP-M10 |
| DP-M14 | Documentation set v1: Getting Started, Supported Effect API, Unsupported Features, Troubleshooting (§79) | docs v1 published in repo `docs/` | Architect | DP-M07 |
| DP-M15 | Source-level diagnostics for proof failures (R4 mitigation: understandable errors) | diagnostic UX + worked examples [KPI-res-06] | Senior TS/Effect engineer | DP-M06 |
| DP-M16 | Gate G2 evidence pack + MVP acceptance review vs §92 | Gate G2 pack | Architect/product lead | DP-M01…DP-M15 |

### 4.3 Entry criteria

| ID | Criterion |
| --- | --- |
| DP-E04 | Gate G1 passed and recorded; subset selection confirmed by §70 data, not aspiration. |
| DP-E05 | QA/test engineer and shared DevOps/CI engineer onboarded (§75 pilot support roles, pulled forward). |
| DP-E06 | IR v0 schema frozen enough to stabilize extractor/backend contracts; changes after DP-M04 require gate-level change control (R2 scope discipline). |

### 4.4 Exit criteria and gate (DP-G2)

All §92 items evidenced: extraction ≥90% on supported subset; proof completion ≥90% on selected pilot invariants; deterministic output; source-level diagnostic mapping; CI integration; version-pinned Lean build; external contract support; verification report generation; golden + negative suites green; documented limitations. Independent reviewer (QA, per Cofer's independence discipline) countersigns the pack. Failure of any threshold → iterate inside Phase 1; scope may not grow to compensate (R2).

**Deliverables (§71):** `effect-lean` CLI · IR format · Lean core library · source mapping · verification reports · CI support · golden-test suite · documentation.

---

## 5. Phase 2 — Production Pilot (DP-G3)

**Indicative duration:** 8–12 weeks (§72). One real application or critical subsystem; §93.2 requires critical invariants identified independently of the tool team where possible.

### 5.1 Objectives

1. Verify at least one real critical business workflow, traceable to business requirements (§93.1, §93.3).
2. Measure the full §72/§94 metric set: proof coverage, engineering effort, proof maintenance, CI time, developer friction, defects found, DORA impact, cost per invariant, client willingness to pay.
3. Test commercial demand explicitly — the technology working is not the business case (R8, §7 G6).
4. Decide productization on collected data only (§93.12, §72).

### 5.2 Work breakdown structure

| ID | Work package | Output / evidence | Owner persona | Depends on |
| --- | --- | --- | --- | --- |
| DP-P01 | Pilot selection and scope contract: one real critical subsystem, agreed boundaries | pilot charter with selected scope + business risk justification | Architect/product lead | DP-G2 |
| DP-P02 | Critical invariants identified independently of the tool team where possible (§93.2); domain-expert ownership of the invariant register is this plan's own strengthening of that criterion | invariant register with business sign-off | Domain expert + architect (Heitmeyer) | DP-P01 |
| DP-P03 | Formal specifications traceable to business requirements (§93.3) | traceability matrix: requirement → spec → proof | Architect | DP-P02 |
| DP-P04 | Extract + prove pilot scope: ≥80% critical-invariant coverage, ≥90% proof coverage on selected scope (§94) | coverage dashboards [KPI-res-02] | TS + Lean engineers | DP-P03 |
| DP-P05 | Semantic-fidelity checks on pilot modules: differential testing against runtime behavior (R1 mitigation) | differential test evidence [KPI-res-11] | Lean/FM engineer | DP-P04 |
| DP-P06 | Proof-maintenance measurement over multiple real changes (§93.5) | maintenance log with restoration minutes [KPI-res-03] | QA engineer + Humphrey instrumentation | DP-P04 |
| DP-P07 | CI impact (§93.6) and DORA guardrails: lead time, change fail rate, deployment rework (§93.7) | CI/DORA dashboards [KPI-res-04] [KPI-res-07] | DevOps/CI engineer | DP-P04 |
| DP-P08 | Verification cost capture: proof effort and cost per verified invariant (§60.5, §94) | cost model workbook [KPI-res-05] | Architect (Boehm economics) | DP-P06 |
| DP-P09 | Strength demonstration: ≥1 invariant shown stronger than ordinary example testing (§93.9) | attributable defect/regression case study [KPI-res-08] | Lean/FM engineer + QA | DP-P05 |
| DP-P10 | Client-facing verification reports: scope, assumptions, contracts, excluded behavior; stakeholder walkthrough (§93.10, §58) | client report + comprehension attestation [KPI-res-10] | Architect (Rushby/Cofer evidence framing) | DP-P08 |
| DP-P11 | Commercial validation: willingness-to-pay tested in pilot/commercial discussions (§93.11, §94) | stakeholder assessment records [KPI-res-15] | Product lead | DP-P10 |
| DP-P12 | Reuse economics tracking: new proof cost, reused theorem count, reuse %, library growth (§97) | reuse ledger [KPI-res-09] | Lean/FM engineer (Butler) | DP-P04 |
| DP-P13 | Pilot retrospective + experience-factory packaging of reusable patterns (Basili) | lessons learned + Contracts/Spec pattern library update | All roles | DP-P06…DP-P12 |
| DP-P14 | Gate G3 evidence pack + productization decision review vs §93 (all 12 criteria) and §94 KPI table | Gate G3 pack + recorded decision | Product lead | DP-P13 |

### 5.3 Entry criteria

| ID | Criterion |
| --- | --- |
| DP-E07 | Gate G2 passed; MVP accepted with §92 thresholds met on the pilot candidate's construct profile. |
| DP-E08 | Pilot application/subsystem selected with named business owner and domain expert committed (§75). |
| DP-E09 | Baseline DORA and effort measurements captured before verification begins — no regression claims without baselines (§94). |

### 5.4 Exit criteria and gate (DP-G3)

All §93 criteria 1–12 evidenced, with the §94 KPI table populated (baseline vs actual for each row). Productization proceeds only if: coverage targets met; maintenance effort and CI impact within agreed engineering thresholds; at least one demonstrable strength-over-testing case; stakeholders understand scope/assumptions; willingness to pay tested; and the data supports the decision (§93.12). The engineering thresholds are made objective by delegation to the measurement system: the KPI committee owns the threshold gates for [KPI-res-03], [KPI-res-04], and [KPI-res-05]; they are baseline-pending (status PENDING, fail-closed) until Phase 1–2 baseline data exists, are ratified from that data at the DP-P13 retrospective before DP-P14 evidence assembly, and a criterion with no ratified threshold is treated as not met (§94 sets no maintenance-effort bound — its target is to establish actual cost). No-Go despite technical success is an expected, honorable outcome (R8; §72).

**Deliverables:** verified critical workflow · invariant register + traceability matrix · measured KPI pack (§72 list) · client reports · commercial assessment · Gate G3 decision record.

---

## 6. Phase 3 — V1 (DP-G4)

**Indicative duration:** gated on DP-G3; candidate scope per §73. Nothing from §74 (fiber semantics, structured concurrency, race/interruption reasoning, streams, workflow semantics, distributed state, probabilistic behavior, specification synthesis) is committed — those remain future research.

### 6.1 Objectives

1. Productize the validated capability: harden, integrate, and broaden the supported surface only where Gate G3 data justifies it (§73 list).
2. Attack the two dominant cost drivers with evidence: developer friction (R4) and CI performance (R7).
3. Grow the reusable library flywheel — the §97 reuse-economics hypothesis (cost per invariant falls with library growth) becomes a managed product feature, not an accident (Butler; §96.9–10).

### 6.2 Work breakdown structure

| ID | Work package | Output / evidence | Owner persona | Depends on |
| --- | --- | --- | --- | --- |
| DP-V01 | Productization plan derived from Gate G3 data (never from demos alone, §72) | productization memo with scope rationale per §73 candidate | Product lead | DP-G3 |
| DP-V02 | Effect Schema integration (§73) | schema adapter + tests; `@effect-lean/schema` package candidate (§78) | Senior TS/Effect engineer | DP-V01 |
| DP-V03 | Stronger state modeling + resource semantics (§73) | `EffectLean.State/Resource` modules with soundness notes | Lean/FM engineer | DP-V01 |
| DP-V04 | Diagnostics and UX improvements (R4; §73 better diagnostics) | improved diagnostics + friction delta [KPI-res-06] | Senior TS/Effect engineer | DP-V01 |
| DP-V05 | Incremental verification (R7; §73) | incremental CI mode + measured CI-time delta [KPI-res-04] [KPI-res-13] | Lean/FM + DevOps | DP-V01 |
| DP-V06 | VS Code integration (§73, G4; LSP groundwork per Ullrich) | `@effect-lean/vscode` package (§78) | Senior TS/Effect engineer | DP-V04 |
| DP-V07 | Proof automation and tactic library growth (§73) | `Tactics.lean` v2 + automation success-rate stats | Lean/FM engineer | DP-V03 |
| DP-V08 | Reusable domain libraries (§73, §96.10) | domain library v1 + updated reuse ledger [KPI-res-09] | Lean/FM engineer (Butler) | DP-V07 |
| DP-V09 | Formal verification dashboard (§73; G5 measurement surface) | dashboard serving [KPI-res-01]…[KPI-res-05] | DevOps + architect | DP-V05 |
| DP-V10 | Gate G4: V1 release review — §92 regression re-run + new-feature acceptance + release evidence pack | Gate G4 pack, release record | Product lead + QA (independent) | DP-V02…DP-V09 |

### 6.3 Entry criteria

| ID | Criterion |
| --- | --- |
| DP-E10 | Gate G3 passed with recorded productization decision and funded scope selection. |
| DP-E11 | §95 stop conditions re-checked against pilot data — none fired. |
| DP-E12 | Lean toolchain upgrade policy agreed (Baanen: pinned toolchain versions per LB-007; cross-release Effect compatibility per §53; generated-tree stability across Lean releases as this plan's own upgrade-stability requirement) before surface growth. |

### 6.4 Exit criteria and gate (DP-G4)

V1 releases when: §92 thresholds still hold at regression; each shipped §73 feature has its own acceptance evidence; proof-automation and incremental-verification deltas are measured, not asserted; the reuse ledger shows the §97 trend (reuse % rising, cost per invariant falling). Release pack follows the same ALCOA+ discipline; Cofer-style tool-qualification notes (what the tool itself is trusted to do, §57) are updated for every pipeline change.

**Deliverables:** productized V1 per the approved §73 scope · `@effect-lean/schema` · `@effect-lean/vscode` · `EffectLean.State/Resource` · diagnostics and incremental-verification improvements with measured deltas · domain library v1 · verification dashboard · release evidence pack for Gate G4 (§92 regression run, per-feature acceptance records, updated reuse ledger and tool-qualification notes, release record).

---

## 7. Milestone Timeline

Indicative schedule from the 2026-09-22 planning baseline, using the §70–§72 duration ranges (Phases 0–1 at the long end for gate discipline; V1 scope-dependent, no §73 envelope). Working-day sums fit the envelopes: Phase 0 = 20d (4 wks), Phase 1 = 50d (10 wks, incl. the DP-M16 gate-pack bar), Phase 2 = 57d (within 8–12 wks). Durations are planning envelopes, not commitments — spiral loops may re-enter a phase at the gates.

```mermaid
gantt
    title Effect Lean indicative schedule (baseline 2026-09-22)
    dateFormat YYYY-MM-DD
    axisFormat %Y-%m
    excludes weekends

    section Phase 0 - Feasibility
    Corpus and prototypes (DP-F01-F05)       :p0a, 2026-09-28, 10d
    E2E proof and refactor trial (DP-F06-F09) :p0b, after p0a, 6d
    Baseline and gate pack (DP-F10-F12)       :p0c, after p0b, 4d
    Gate G1 review                            :milestone, g1, after p0c, 0d

    section Phase 1 - MVP
    Subset spec and extractors (DP-M01-M04)   :p1a, after g1, 14d
    Lean core and CLI (DP-M05-M09)            :p1b, after p1a, 14d
    CI and test suites (DP-M10-M13)           :p1c, after p1b, 11d
    Docs and diagnostics (DP-M14-M15)         :p1d, after p1c, 7d
    Gate G2 pack assembly (DP-M16)            :p1e, after p1d, 4d
    Gate G2 review                            :milestone, g2, after p1e, 0d

    section Phase 2 - Production Pilot
    Charter and invariants (DP-P01-P03)       :p2a, after g2, 8d
    Verify pilot scope (DP-P04-P06)           :p2b, after p2a, 25d
    Measure and report (DP-P07-P12)           :p2c, after p2b, 18d
    Retrospective and gate pack (DP-P13-P14)  :p2d, after p2c, 6d
    Gate G3 decision                          :milestone, g3, after p2d, 0d

    section Phase 3 - V1
    Schema, state, resource (DP-V02-V03)      :p3a, after g3, 25d
    DX, incremental, VS Code (DP-V04-V07)     :p3b, after p3a, 25d
    Libraries and dashboard (DP-V08-V09)      :p3c, after p3b, 15d
    Release review pack (DP-V10)              :p3d, after p3c, 5d
    Gate G4 release review                    :milestone, g4, after p3d, 0d
```

---

## 8. Staffing Plan (PRD §75–§76)

Role-to-phase staffing per §75, with the TSP practice of explicit role launches at each phase start (Humphrey). Skills mapped from §76; Lean-side conventions owned by the Lean/FM engineer with mathlib-idiomatic style (Baanen) and toolchain/build discipline (Ullrich).

| Phase | Role | FTE | Key §76 skills exercised | Grounding |
| --- | --- | --- | --- | --- |
| 0 | Senior TypeScript/Effect engineer | 1.0 | TS Compiler API, ASTs, type/module resolution; Effect semantics, Context, Layer, typed errors | extractor/IR work packages DP-F02–F04, F07 |
| 0 | Lean/formal-methods engineer | 1.0 | inductive types, theorem proving, dependent types, tactics; operational semantics, soundness | DP-F05, F06, F08, F09, F11 |
| 0 | Architect/product lead | 0.25–0.5 | compiler architecture, IR design; measurement design | DP-F01, F10, F12; owns gate record |
| 1 | + QA/test engineer | 0.5 → 1.0 | test design, golden/negative suites, independence for gate countersign (Cofer) | DP-M11, DP-M16 countersign |
| 1 | + DevOps/CI engineer (shared) | 0.25–0.5 | CI, reproducible builds, developer tooling | DP-M10, DP-M13 |
| 2 | + Domain expert | 0.25–0.5 | business invariants of the pilot subsystem | DP-P02, DP-P09 |
| 2 | Client technical + risk/compliance stakeholders | part-time | evidence review; assurance value assessment (§10.5, §10.6) | DP-P10, DP-P11 |
| 3 | Product team + VS Code/tooling engineer | 1.0–2.0 incremental | LSP/IDE tooling (§76 developer tooling) | DP-V04–V06 |

Staffing escalates only through gates: Phase 0 stays at the minimal §75 feasibility team; pilot support roles join at Phase 1 (pulled forward from §75's pilot list so measurement and CI discipline exist before the pilot); domain and commercial roles join exactly when the §93 criteria need them. Total peak ≈ 4.5–5.5 FTE during Phase 2 — deliberately small to keep cost-per-invariant data honest (Boehm: cost drivers dominated by team capability and product complexity, not headcount).

---

## 9. Risk-Managed Schedule (PRD §90)

Every PRD risk R1–R8 carries a named owner persona, planned mitigations as WBS references, and a trigger metric as a `[KPI-res-xx]` placeholder for the KPI committee to define and threshold. Risk exposure (probability × impact) is re-scored at every gate (Boehm); trends are tracked with SPC charts rather than single-point alarms (Deming).

| PRD risk | Treatment | Owner persona | Mitigation (plan actions) | Trigger metric (KPI committee fills) | Gate impact |
| --- | --- | --- | --- | --- | --- |
| R1 Semantic mismatch (Critical) | DP-RT1 | Lean/FM lead; evidence framing Rushby + Cofer | Restricted subset; explicit Semantic Model doc (§79); differential testing (DP-P05); source mapping (DP-M06); formal correspondence work item in Phase 3; transparent trust model (§57) | [KPI-res-11] differential-test escapes; [KPI-res-01] | G1 blocks if any unexplained mismatch; G3 blocks if escapes trend adverse |
| R2 Scope explosion | DP-RT2 | Architect/product lead (Boehm) | Sequential subset growth only (§18.1, §71); non-goals DP-NG6 enforced; §74 parked; change control at gates; supported-subset churn watched | [KPI-res-12] supported-subset churn rate | Any phase: new construct requests routed to next-phase planning, not absorbed |
| R3 Proof maintenance becomes expensive | DP-RT3 | Architect (Humphrey discipline) | Measure from the beginning (DP-F10, DP-M13, DP-P06); PSP-style per-engineer restoration logs; automation investment in Phase 3 sized by this data (DP-V07) | [KPI-res-03] proof-maintenance effort / restoration time | G3 blocks productization if maintenance cost exceeds value evidence (§95) |
| R4 Weak developer adoption | DP-RT4 | Senior TS/Effect engineer (Ullrich for LSP/DX) | Source-level diagnostics (DP-M15, DP-V04); automated tactics (DP-V07); Effect-native specs (DP-M12); VS Code (DP-V06); examples + training (DP-M14); friction measured, not assumed | [KPI-res-06] developer friction | G2: diagnostics quality review; G3: friction vs threshold |
| R5 False assurance | DP-RT5 | Architect (Rushby report structure; Cofer evidence taxonomy; Butler honesty calibration) | Mandatory P4 report fields (DP-M08, §17 P4); client report guide (DP-P10); independent QA countersign at G2/G3; every report states model, assumptions, external contracts, excluded behavior (§90 R5) | [KPI-res-10] stakeholder comprehension check; [KPI-res-16] audit-finding count | G2 blocks if reports cannot state scope; G3 requires comprehension attestation |
| R6 Effect API evolution | DP-RT6 | Senior TS/Effect engineer (versioning discipline per Baanen/Ullrich) | Version-gated adapters (DP-M02); stable IR as the compatibility contract (DP-M04); Effect version pinned per release; adapter matrix maintained | [KPI-res-14] upstream API breakage count / adapter MTTR | Any gate: unhandled upstream breakage = conditional pass until adapter matrix updated |
| R7 CI performance | DP-RT7 | DevOps/CI + Lean/FM (build toolchain per Ullrich) | Incremental builds, caching, modular proofs, parallel CI from Phase 1 (DP-M10); incremental verification in Phase 3 (DP-V05); proof-size monitoring (§90 R7) | [KPI-res-04] verification CI time; [KPI-res-13] proof size / build perf trend | G2/G3: CI time must stay within agreed engineering threshold (§94) |
| R8 Weak commercial demand | DP-RT8 | Product lead (Boehm unit economics) | Commercial validation as explicit pilot KPI (DP-P11); cost per invariant tracked (DP-P08); willingness-to-pay tested before productization (§93.11); reuse economics as the long-run cost lever (§97, DP-P12) | [KPI-res-05] cost per verified invariant; [KPI-res-15] willingness to pay | G3: No-Go is a valid outcome; §72 forbids productizing on demos alone |

---

## 10. Quality Gates and Acceptance Criteria per Phase

GxP discipline: each gate is a documented review over an ALCOA+ evidence pack; acceptance criteria trace directly to PRD sections; independent countersign where stated. Independence is defined operationally: a countersigner is not an author of, nor a contributor to, any artifact in the pack they attest, and countersign follows the GXP preparer/reviewer separation — any exception requires a documented waiver. Deming's rule applies to all gates: measure the process (extraction success, proof-failure trends), not just celebrate outputs (proof counts); paired metrics prevent gaming (e.g., extraction success is always reported with rejection-rate honesty — silent approximation is a P2 violation).

| Gate | Phase exit | Acceptance criteria (PRD-traced) | Required evidence (summary) | Independence |
| --- | --- | --- | --- | --- |
| DP-G0 | Planning baseline (pre-Phase 0) | this plan baselined per §70 phase structure and §75 staffing: scope/non-goals (§1), phase-gate model (§2), staffing (§8), and measurement discipline (§11) accepted; §70–§73 envelopes acknowledged | baselined plan + recorded sponsor approval; DP-E01–DP-E03 agreed as the Phase 0 entry contract | product lead approves; sponsor sign-off recorded in the plan decision log |
| DP-G1 | Phase 0 | §70 go/no-go conditions; §91 criteria 1–14 | corpus manifest; extractor/IR/backend prototypes; one E2E proof + traceability record; refactor journal; reproducible-build hashes; effort baseline; limitations memo | architect review; engineers attest their own artifacts |
| DP-G2 | Phase 1 | §92 full list (≥90% extraction on supported subset; ≥90% proof completion on selected invariants; determinism; diagnostics; CI; pinned toolchain; contracts; reports; golden + negative suites; documented limitations) | dashboard exports [KPI-res-01], suite runs, report samples, docs v1 | QA countersign (Cofer independence) |
| DP-G3 | Phase 2 | §93 criteria 1–12 + §94 KPI table (baselines vs actuals); maintenance/CI thresholds per the DP-P13 ratification recorded before DP-P14 assembly — fail-closed until ratified | coverage dashboards [KPI-res-02]; maintenance log [KPI-res-03]; CI/DORA [KPI-res-04], [KPI-res-07]; cost workbook [KPI-res-05]; defect case study [KPI-res-08]; client attestations [KPI-res-10]; willingness-to-pay records [KPI-res-15]; reuse ledger [KPI-res-09] | domain expert + client stakeholder sign-off; QA countersign |
| DP-G4 | Phase 3 | §92 regression re-run + per-feature acceptance for shipped §73 items + §97 trend check | regression run; automation/incremental deltas [KPI-res-04], [KPI-res-13]; updated reuse ledger [KPI-res-09]; updated tool-qualification notes (§57) | QA countersign; product release record |

Global stop conditions (§95) and go-forward signals (§96) are re-evaluated as standing agenda items at every gate. Failure evidence is first-class: a No-Go pack documenting a §95 stop condition is an acceptable program outcome and must be archived as such.

---

## 11. Measurement Discipline (GQM + PSP)

Per Basili, every metric is derived through GQM so it traces to a decision it informs — no orphan dashboards. Per Humphrey, the unit of measurement is the working engineer: PSP-style time and defect logs on proof work, aggregated TSP-style per phase. Per Deming, metrics monitor the process over time (SPC), and anti-gaming pairs are declared up front.

**GQM pointer (worked example, extended per metric by the KPI committee):**

- **Goal** (from §7 G5): characterize proof-maintenance economics to decide productization (R3).
- **Question:** what does it cost to restore proofs after a real change, per engineer and per module?
- **Metrics:** proofs broken per change; restoration minutes per proof; restoration minutes per 100 LOC changed → `[KPI-res-03]`, emitted by DP-M13/DP-P06.

**Metric emitters (DP items that must emit data):**

| Emitter DP item | Metric | Placeholder | Decision informed |
| --- | --- | --- | --- |
| DP-M03 | extraction success on supported subset | [KPI-res-01] | subset growth; R2/R1 |
| DP-P04 | critical-invariant + proof coverage | [KPI-res-02] | §93.1/§93.2; G3 |
| DP-M13, DP-P06 | proof-maintenance effort, restoration time | [KPI-res-03] | R3; G3 productization |
| DP-M10, DP-V05 | verification CI time | [KPI-res-04] | R7; §94 threshold |
| DP-F10, DP-P08 | proof effort; cost per verified invariant (§60.5) | [KPI-res-05] | G1/G3 economics; R8 |
| DP-M15, DP-V04 | developer friction | [KPI-res-06] | R4 |
| DP-P07 | DORA guardrails: lead time, fail rate, rework | [KPI-res-07] | §93.7 regression check |
| DP-P09 | attributable critical defects found | [KPI-res-08] | §96.6 value evidence |
| DP-P12, DP-V08 | reused theorem count, reuse %, library growth (§97) | [KPI-res-09] | reuse economics; V1 library investment |
| DP-P10 | client value perception; comprehension attestation | [KPI-res-10] | R5; G3 |
| DP-P05 | semantic fidelity (differential escapes) | [KPI-res-11] | R1; trust model (§57) |
| gates | supported-subset churn | [KPI-res-12] | R2 scope control |
| DP-M10, DP-V05 | proof size / build performance trend | [KPI-res-13] | R7 |
| DP-M02 | upstream API breakage count / adapter MTTR | [KPI-res-14] | R6 |
| DP-P11 | willingness to pay (§93.11) | [KPI-res-15] | R8; G3 |
| gates (QA countersign) | audit-finding count | [KPI-res-16] | R5; gate-review quality |

Anti-gaming pairs (Deming): `[KPI-res-01]` extraction success is always read against rejection honesty (a rising success rate with silent approximations is process failure, P2); `[KPI-res-09]` reuse % is read against library size; `[KPI-res-04]` CI time is read against proof coverage so "faster" cannot be bought by verifying less. The experience-factory loop (Basili): each gate's retrospective feeds the Contracts/Spec pattern library, and the cost model is recalibrated before the next phase's estimates are baselined (Boehm).

---

## 12. Documentation Deliverables Register (PRD §79)

The §79 document set, phased. The supported-subset document is the priority artifact — it is the boundary of every claim the tool makes (P2; Heitmeyer: the spec layer is where trust is pinned).

| Document (§79) | Introduced | Hardened | Owner role | WBS |
| --- | --- | --- | --- | --- |
| Supported TypeScript Subset | Phase 0 (draft in DP-F11 memo) | Phase 1 normative | Architect | DP-M01 |
| Semantic Model | Phase 0 (trust-boundary memo) | Phase 1 formal | Lean/FM lead | DP-F11, DP-M06 |
| Unsupported Features | Phase 0 (diagnostic log) | Phase 1 | Senior TS/Effect | DP-F07, DP-M14 |
| Getting Started | — | Phase 1 | Architect | DP-M14 |
| Supported Effect API | — | Phase 1 | Senior TS/Effect | DP-M02, DP-M14 |
| Specification Guide | — | Phase 1 | Architect + Lean/FM | DP-M12 |
| Contract Guide | — | Phase 1 | Lean/FM (Butler) | DP-M09 |
| Lean Guide | — | Phase 1 → Phase 3 | Lean/FM | DP-M14, DP-V07 |
| CI Guide | — | Phase 1 | DevOps/CI | DP-M10 |
| Troubleshooting | — | Phase 1 | Architect | DP-M14, DP-M15 |
| Soundness / Trust Model | — | Phase 2 | Lean/FM lead + architect | DP-P10 (§57, §58) |
| Client Verification Report Guide | — | Phase 2 | Architect | DP-P10 |
| Performance Guide | — | Phase 2 draft → Phase 3 | DevOps + Lean/FM | DP-P07, DP-V05 |

---

## 13. Example Phase-Exit Checklist (Gate G1, BDD Form)

Living-documentation form of the DP-G1 checklist (§70 conditions; §91 criteria 1–14). Every scenario cites its evidence source; the same pattern instantiates for G2–G4. This is the BDD contract the BDD committee's scenarios link back to.

```gherkin
Feature: Phase 0 exit — Gate G1 feasibility review (PRD §70, §91)
  The gate evidence pack must cover all feasibility acceptance
  criteria before Phase 1 staffing and budget are released.

  Background:
    Given the Gate G1 evidence pack is assembled from DP-F01..DP-F12
    And each artifact is attributable, dated, and reproducible

  Scenario: Technical evidence is complete (PRD §91.1-8)
    When the reviewer walks criteria 1 through 8
    Then representative TypeScript projects were parsed (DP-F02)
    And supported Effect constructs were detected and recorded (DP-F02)
    And IR generation was deterministic across reruns (DP-F03)
    And generated Lean compiled from the pinned toolchain (DP-F04, DP-F09)
    And at least one meaningful business invariant is machine-checked (DP-F06)
    And a source-to-proof traceability record exists (DP-F06)
    And unsupported semantics were rejected with explicit diagnostics (DP-F07)

  Scenario: Engineering evidence is complete (PRD §91.9-11)
    Given generated and hand-written Lean live in separate trees (P3)
    When the controlled-refactor journal (DP-F08) is replayed
    Then the proof was restored and restoration minutes are recorded
    And a clean checkout reproduces the build byte-identically (DP-F09)

  Scenario: Business evidence is complete (PRD §91.12-14)
    Given effort logs exist for every formalization task (DP-F10)
    When cost per formalized invariant is computed
    Then at least one use case has a documented business-risk justification (DP-F01)
    And a client stakeholder has attested tangible assurance value

  Scenario: Go/No-Go decision is recorded (PRD §70)
    Given all prior scenarios pass or carry signed waivers
    When the review board votes
    Then the decision is "proceed" only if
      representative programs extracted AND invariants proved
      AND the workflow is maintainable AND limitations are understood
    And a "no-go" records which PRD §95 stop condition fired, with evidence
```

---

## 14. Traceability Notes for Integration

- ID blocks in this artifact: scope DP-S1…S6, non-goals DP-NG1…NG7, gates DP-G0…G4, WBS DP-F01…F12 / DP-M01…M16 / DP-P01…P14 / DP-V01…V10, entry criteria DP-E01…E12, risk treatments DP-RT1…RT8.
- `[KPI-res-01]`…`[KPI-res-16]` are reserved handles (15–16 added during rework: willingness to pay, audit-finding count): the KPI committee owns their definitions, formulas, and thresholds; this plan owns their emission points and gate consumption. Ratified identifiers live in `.reports/data/kpis.json`; reserved handles are provisional and map to ratified IDs at integration.
- PRD section anchors used: §7–§10 (goals, non-goals, personas), §17–§18 (principles, MVP subset), §32 (specifications), §36 (Lean backend requirements), §42 (verification policies), §52 (reproducibility), §56 (security requirements), §57–§60 (TCB, report, coverage, KPIs) as cited by personas, §70–§79 (roadmap, team, skills, repo, packages, docs), §90–§97 (risks, acceptance, KPIs, failure/success, reuse economics).
- Every gate consumes §95 stop conditions and §96 success signals as standing agenda items; the URS→FR→DS→BDD→KPI→Evidence cross-linking is completed by the integration pass.
