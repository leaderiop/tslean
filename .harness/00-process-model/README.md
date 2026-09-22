# 00 — Process Model: the loop, the gates, the spine

> **Document ID:** HARNESS-00-MODEL · **Version:** 0.1 · **Date:** 2026-09-22 · **Status:** Baseline · **Upstream:** EL-COUNCIL-07-SPECS

## 1. Purpose and inputs

This document is the reading key for the whole harness. The six stage directories (`01-idea` … `06-docs-writing`) answer "what do I do at this stage". This document answers the question the stage files cannot: **why the stages are shaped this way, where they bend, and what flows between them.**

The stage list descends from the product intuition — IDEA → SPEC WRITING → SPEC VALIDATION → TDD/BEHAVIORAL TESTING → IMPLEMENTATION-vs-SPEC → DOCS — but the research across `../qadi/`, `../hex-di/`, and the council artifacts corrects three things about it, and each correction changes how you work day to day:

**MODEL-D1 — It is a loop with gates, not a line.** Every precedent treats the lifecycle as cycles around a fixed spine, with mechanical gates at the joints. qadi's ADR lifecycle is the clearest expression: a decision is written `Proposed` *before* implementation and only becomes `Accepted` when its behavior, invariant, and scenario land together (`../qadi/spec/README.md`, ADR-QD-018…024 narrative) — that is a loop from stage 01 through 02/04/05 back to 02, enforced by a status field. Artifact 04's BDD loop is the same shape at feature scale: Discover → Formulate → Automate → Verify, with gate BDD-G1 (Fagan) before automation and gate BDD-G2 (proof) before merge, and an UNPROVEN verdict re-entering the ritual as a *business* question — change the code or change the spec, never silently patch the proof (BDD-D2, `EL-COUNCIL-04-BDD` §2).

**MODEL-D2 — Validation is continuous, and only the deep validation is a stage.** Machine checks (registry↔disk, link integrity, compiled examples, verdict↔report equality) run at *every* commit through one merge gate (`EL-COUNCIL-07-SPECS` SPD-C2; qadi runs 24 gates on every `pnpm check`, `../qadi/spec/process/definitions-of-done.md`). Stage 03 (`../03-spec-validation/README.md`) is therefore not "the phase where we check the spec" — it is the home of the *bounded human* validation (Fagan inspections) and the *completeness analysis* (gap taxonomy, traceability asymmetry, assumption registers) that no checker can do. If you are "in stage 03", you are doing work machines cannot; if a machine could do it, it belongs in the gate, not the stage.

**MODEL-D3 — Every stage produces evidence, and the evidence is the product.** For a GxP-grade verification toolchain, the loop's output is not just code and docs; it is the evidence chain — URS records, inspection records, feature scenarios, verification reports, gate logs — each attributable, contemporaneous, and hash-linked (`EL-COUNCIL-06` GXP-DI-01…09, `../10-cross-cutting/evidence-gxp.md`). qadi's CCR register demonstrates the end state: a merge-gate table where every gate cites the change record that introduced it, and a document history that reads as a forensic log of the project's real defects (`../qadi/spec/process/definitions-of-done.md`, `../qadi/spec/README.md` Document history).

## 2. The lifecycle

```mermaid
flowchart TD
    subgraph stages["Stages (directories 01–06)"]
        A["01 IDEA<br/>capture · discovery · scope · decision seeding"]
        B["02 SPEC WRITING<br/>URS · behaviors · invariants · ADRs · component specs"]
        C["03 SPEC VALIDATION<br/>Fagan · completeness · gap registers"]
        D["04 BEHAVIOR TESTING<br/>BDD · PBT · fixtures · mutation"]
        E["05 IMPLEMENTATION<br/>spec-conformant code · proofs · conformance checks"]
        F["06 DOCS WRITING<br/>user docs in the same change"]
    end
    subgraph joints["Gates at the joints"]
        G1{"BDD-G1 / GXP-FI-01<br/>feature inspection"}
        G2{"GXP-FI-00/02<br/>URS & spec inspection"}
        G3{"pnpm check<br/>machine gates"}
        G4{"BDD-G2 / proof gate<br/>§82 policy"}
    end
    A --> B
    B --> G2
    G2 -- "defects → rework" --> B
    G2 -- "pass" --> D
    D --> G1
    G1 -- "defects → rework" --> D
    G1 -- "pass" --> E
    E --> G3
    G3 -- "fail" --> E
    G3 -- "pass" --> G4
    G4 -- "UNPROVEN → business decision" --> A
    G4 -- "PROVEN" --> F
    F --> G3
    E -.->|"same-change rule: code change obligates spec/traceability change"| B
    F -.->|"same-change rule: docs are projections, never second source"| B
```

Reading: the only forward-only edge is A→B→(gates)→D→E; everything else can loop, and two edges are *obligated* to loop backward (dotted): an implementation change that touches behavior must update the behavior doc, invariant, and traceability in the **same change** (qadi AGENTS.md §11; `../05-implementation/README.md` IMPL-P set), and docs must be regenerated from the spec state, never hand-forked (`SPD-P1`).

## 3. Stage map

| Stage | Directory | Question it answers | Primary artifacts | Gate out | Evidence emitted |
|---|---|---|---|---|---|
| Idea | `../01-idea/README.md` | What is worth building, for whom, and what do we refuse? | IDEA.md, Proposed ADRs, scope boundary, GQM frame | Three-amigos produced an invariant sentence | Idea record, scope ADR |
| Spec writing | `../02-spec-writing/README.md` | What exactly do we claim, in checkable language? | URS rows, BEH docs, INV entries, ADRs, component specs | GXP-FI-00/02 inspection | URS records, spec revisions (CCR) |
| Spec validation | `../03-spec-validation/README.md` | Is the spec complete, unambiguous, and gap-free? | Inspection records, gap registers, assumption register | Inspection exit | Inspection YAML, defect metrics |
| Behavior testing | `../04-behavior-testing/README.md` | How do we make the claim fail when reality diverges? | .feature files, step worlds, fixtures, PBT suites, mutation configs | BDD-G1 (features), mutation break:80 | Scenario runs, mutation scores, golden diffs |
| Implementation | `../05-implementation/README.md` | Does the artifact (TS toolchain + Lean model) match the claim? | Code, Lean proofs, conformance check runs, impact assessments | `pnpm check` + BDD-G2 proof gate | Verification reports (el-report/1), gate logs |
| Docs writing | `../06-docs-writing/README.md` | Can a user succeed without reading the spec? | docs/ set, compiled examples, maps | Doc gates (examples compile, api surface, publish status) | Doc gate logs, updated maps |

Cross-cutting (apply at every stage): `../10-cross-cutting/traceability.md` (the ID spine), `../10-cross-cutting/evidence-gxp.md` (ALCOA+ evidence layer), `../10-cross-cutting/measurement.md` (GQM/KPI), `../10-cross-cutting/change-control.md` (CCR/ADR lifecycle).

## 4. Roles

| Role | Sits in stages | Duty | Source |
|---|---|---|---|
| Business owner (risk/compliance) | 01, 04 | States the invariant in business terms; confirms wording *is* the meaning; reads verdicts | BDD-D2 ritual table |
| Developer (Effect) | 01, 04, 05, 06 | Walks code paths; wires steps; keeps CI green | BDD-D2 |
| FM engineer (Lean) | 01, 02, 04, 05 | Drafts `{P} op {Q}`; emits obligations; discharges or repairs proofs | BDD-D2 |
| Fagan roles: Author / Moderator / Reader / Recorder | 02→03, 04→05 boundaries | Structured inspection; defects identified, not solved; metrics logged | `EL-COUNCIL-06` §9 |
| QA / assurance owner | all | Owns evidence register, CAPA, policy tiers | `EL-COUNCIL-06` §1 |

No self-inspection on `critical` artifacts (GXP-FI gate rule).

## 5. The loop-back obligations (what makes it a harness, not a waterfall)

| # | Obligation | Trigger | Precedent that demands it |
|---|---|---|---|
| L1 | Code change ⇒ behavior doc + invariant + traceability in the same change | Any public-behavior diff | qadi AGENTS.md §11; the `@qadi/http` fail-open existed because "nothing normative sat between the ADR's prose and the code" (CCR-QD-058/059) |
| L2 | Shrunk PBT failure ⇒ named negative fixture + scenario | Any BDD-P property failure | BDD-D7 ("the only path a PBT finding takes back into BDD") |
| L3 | UNPROVEN verdict ⇒ business decision (change code or change spec), CAPA if regression | Proof gate failure | PRD §82; BDD-G2; GXP-FM-10 treats spec-weakening as a signature event |
| L4 | Fagan defect ⇒ checklist update, not just artifact fix | Any major inspection defect | Fagan preventive action in CAPA flow (`EL-COUNCIL-06` §7) |
| L5 | New exception to a house rule ⇒ budget entry + written reason, enforced both directions | Any style-rule exception | qadi `SWITCH_BUDGET` (CCR-QD-039): the rule claimed 2 exceptions when there were 4 — enforced by memory alone until scripted |
| L6 | Gate added ⇒ DoD table and `pnpm check` updated together | Any new checker | qadi CCR-QD-036 ("a workflow enumerating its own steps would be a second definition of done") |

## 6. How to read this harness

- **Starting a new feature/component**: read `../01-idea/` then `../02-spec-writing/`; keep `../20-appendices/templates.md` open; link `../10-cross-cutting/traceability.md` for ID allocation.
- **Reviewing a change**: the per-change checklist lives in `../05-implementation/README.md` and duplicates the DoD doc; gates in `../20-appendices/checker-catalog.md`.
- **Onboarding an AI agent**: this README → `../02-spec-writing/` (templates and ID rules) → `../03-spec-validation/` (what "done" means for a spec) → `../20-appendices/checker-catalog.md` (what the machine will check) → `../20-appendices/evidence-catalog.md` (why each rule exists, with the failure that motivated it).
- **Preparing an audit**: `../10-cross-cutting/evidence-gxp.md` → `../03-spec-validation/` → evidence register per `EL-COUNCIL-06` §11.
- **Why a rule exists**: every practice in the stage files carries a precedent citation; the failure archaeology index in `../20-appendices/evidence-catalog.md` maps documented failures → lessons → preventing practices.

## 7. Evidence index

| Claim | Source |
|---|---|
| Loop-with-status lifecycle (Proposed→Accepted on behavior+invariant+scenario) | `../qadi/spec/README.md` (ADR-QD-018…024 narrative) |
| BDD loop + two gates + UNPROVEN re-entry as business question | `EL-COUNCIL-04-BDD` §1–2 (BDD-D1, D2, G1, G2) |
| Continuous machine validation via one merge gate | `EL-COUNCIL-07-SPECS` SPD-C2; `../qadi/spec/process/definitions-of-done.md` (24 steps) |
| Evidence as product (ALCOA+) | `EL-COUNCIL-06` §3; `../10-cross-cutting/evidence-gxp.md` |
| Same-change rule | qadi AGENTS.md §11 (via `../05-implementation/README.md`) |
| Fail-open precedent (missing normative layer) | `../qadi/spec/README.md` Document history, CCR-QD-058/059 |
| Switch-budget precedent (memory-enforced rule) | `../qadi/spec/process/definitions-of-done.md` (CCR-QD-039 note) |
| CI-is-the-gate precedent | `../qadi/spec/process/definitions-of-done.md` (CCR-QD-036 note) |
