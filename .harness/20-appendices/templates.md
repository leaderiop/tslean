# Templates — copy-paste skeletons for every artifact class

> **Document ID:** HARNESS-AX-TEMPL · **Version:** 0.1 · **Date:** 2026-09-22 · **Status:** Baseline · **Upstream:** EL-COUNCIL-07-SPECS (SPD-T1…T8), EL-COUNCIL-06 (§7, §9), precedents qadi/hex-di

Conventions: `<placeholders>` in angle brackets; `NNN` = zero-padded sequence; fill every field — an empty field is an inspection defect (Fagan type: omission). Fences marked `text`/`markdown`/`yaml`/`gherkin` follow the fence-language rule (artifact 07 SPD-C1 #4; only `typescript` fences are compiled).

## T-1. Document Control header — every `spec/` and `docs/` page

```markdown
> **Document Control**
>
> | Property       | Value |
> | -------------- | ----- |
> | Document ID    | EL-BEH-06 |
> | Revision       | 1.3 |
> | Effective Date | 2026-10-01 |
> | Status         | Effective |
> | Author         | <role> |
> | Classification | Functional Specification |
> | Change History | 1.3 (2026-10-01): <what/why> (CCR-EL-014)<br>1.2 (…): … (CCR-EL-009) |
```

Rules (qadi `spec/process/definitions-of-done.md` CCR-QD-043 lesson): Revision and Effective Date must equal the latest Change History entry; every entry cites a CCR-EL; Status ∈ {Draft, Effective, Withdrawn}.

## T-2. URS entry (SCR-formed)

```markdown
### URS-EL-013 — <single verifiable statement over defined variables>
<2–4 sentences. Named monitored/controlled variables (GXP-RM series).
No "reasonable", "user-friendly", "as appropriate".>
Rationale: <why; PRD anchor; predecessor defect if any>
Acceptance: <the sentence a CI job or checklist item executes to decide PASS/FAIL>
```

Precedent: `../qadi/spec/urs.md` (`### URS-QD-NNN — Title` + Rationale); SCR variables per `EL-COUNCIL-06` §2.1 (GXP-RM-01..08).

## T-3. Behavior document (`spec/behaviors/NN-<topic>.md`)

````markdown
# NN — <Topic>
> Document Control (T-1)
_Previous: [NN-1 — …](./NN-1-….md) | Next: [NN+1 — …](./NN+1-….md)_
---
## BEH-EL-0NN: <Title>
> **Invariant:** [INV-EL-0NN](../invariants.md#inv-el-0nn-<slug>)
> **See:** [ADR-EL-0NN](../decisions/NNN-<slug>.md)
> **DoD:** [Merge gate](../process/definitions-of-done.md#merge-gate)

```text
REQUIREMENT: The extractor SHALL <RFC-2119 statement>. <One requirement per fence.>
RECOMMENDED: <optional practice, with reason>
```

<prose; state space + invariants before transitions for stateful behavior;
one worked example as a ```typescript fence (compiled by check-doc-examples)>
````

Precedent: `../qadi/spec/behaviors/06-services.md`. Corrections land as `> **Corrected (CCR-EL-nnn).** …` asides at the wrong claim's location — never silent rewrites (SPD-P7).

## T-4. Invariant entry (`spec/invariants.md`)

```markdown
## INV-EL-0NN: <property name>
<One-line property statement.>
**Source**: <file + mechanism that structurally enforces it>
**Implication**: <the defect class it forecloses>
**Enforcement**: <test / property / REQ-EL scenario / gate script>
**Related**: [BEH-EL-0NN](…), [ADR-EL-0NN](…)
```

Rule: an invariant without an enforcement mechanism is a wish (qadi `spec/invariants.md` format).

## T-5. ADR (`spec/decisions/NNN-<slug>.md`)

```markdown
# ADR-EL-0NN: <the decision as a full sentence>
> **Status:** Proposed | Accepted | Accepted — <qualification>
> **Date:** YYYY-MM-DD
> **Extracted-from:** <provenance, if retroactive>

## Context
<the question; the forces; what breaks without a decision>

## Decision
<the decision, with a code/type sample where it has a shape>

## Alternatives considered
<each rejected alternative + the reason it lost>

## Consequences
**Positive**: …
**Negative**: …
**Trade-off accepted**: …
```

Lifecycle: `Proposed` before implementation; `Accepted` only when behavior + invariant + scenario have landed; narrowed ADRs say so in Status **and** in `decisions/index.yaml` `status:` (both directions). Nothing may cite a Proposed ADR as evidence of behavior (qadi `spec/README.md`, ADR-QD-018…024; hex-di `docs/decisions/README.md` for Superseded handling).

## T-6. IDEA.md (stage 01 entry artifact)

```markdown
# <Name> — Raw Idea

## What
<2–3 sentences a stranger understands.>

## Key Goals
1. <goal>
2. <goal>

## Non-Goals
- <explicitly refused, with one-line why>

## Architecture sketch
<boxes-and-arrows in text; boundary tables come later, in the spec>

## Dependencies
<packages, services, decisions this stands on>

## Vision alignment
<which PRD use case / product goal this serves>
```

Precedent: `../hex-di/spec/tooling/playground/IDEA.md`, `../hex-di/spec/tooling/devtools/IDEA.md`. Follow-up within stage 01: three-amigos invariant sentence (BDD-D2), Proposed ADRs if a design question blocks the spec, GQM frame (`../10-cross-cutting/measurement.md`).

## T-7. Component feature-spec file set (`spec/components/<slug>/`)

```text
spec/components/<slug>/
├── IDEA.md                          # T-6
├── README.md                        # metadata block + Summary + ToC (file → global section numbers)
├── 01-overview.md                   # 1.1 What Is · 1.2 Goals · 1.3 Non-Goals · 1.4 <phase> Scope
│                                    #   + Architecture with Contains / Does-NOT-Contain tables
├── 02..(N-1)-<topic>.md             # domain sections; numbering continuous across files
├── N-definition-of-done.md          # test-file-convention tree; #### DoD <sec>.<n>: <contract>
│                                    #   tables (| # | Test | Description |); mutation target per area
├── tasks.md                         # Context · Parallelization DAG · phase tasks (T-8)
├── planning/orchestration.yml       # dispatch groups (T-9)
└── verifications/final-verification.md   # completion evidence (T-10)
```

Precedent: `../hex-di/spec/tooling/playground/` (identical structure; DoD file `09` holds global sections 43–44 — numbering is continuous across files by design).

## T-8. Task entry (inside `tasks.md`)

```markdown
- [ ] ### Task 12: Implement <unit>
  **Spec:** `01-overview.md` Section 3.2
  **Files:**
  - `packages/extractor/src/<file>.ts`
  **Key details:**
  - <constraint worth stating twice>
  **Tests (4):** Spec Section 12.2 (DoD table rows 12.2.1–12.2.4)
  **Reference:** <existing code that already does something similar>
```

Precedent: `../hex-di/spec/tooling/playground/tasks.md` — tasks cite exact spec sections and test counts, which is what makes task→spec→test traceability trivial for humans and dispatching agents alike.

## T-9. `planning/orchestration.yml` (agent dispatch)

```yaml
task_groups:
  - name: "Phase 0: Foundation (Tasks 1-3)"
    claude_code_subagent: implementer
  - name: "Phase 1: <Title> (Tasks 4-8)"
    claude_code_subagent: implementer
```

Schema is exactly one key `task_groups` with `{name, claude_code_subagent}`; dependencies live in `tasks.md`'s Parallelization DAG, not here (hex-di precedent, `planning/orchestration.yml`).

## T-10. `verifications/final-verification.md`

```markdown
**Spec:** spec/components/<slug>/ · **Date:** YYYY-MM-DD
**Verifier:** <role or agent id> · **Status:** Passed | Passed with Issues | Failed

## Executive Summary
<3–5 sentences; issues named up front.>

## 1. Tasks Verification
- [x] Task 12: … <evidence: test run, commit>
### Incomplete or Issues
- <task — why — owner>

## 2. Documentation Verification
<spec docs checked; missing documentation listed>

## 3. Roadmap Updates
<what moved from Planned to Shipped, citing the DoD>

## 4. Test Suite Results
<per-package totals; failures quoted; notes>

## 5. End-to-End Verification
<numbered checks, each with Result: PASS + evidence path>

## 6. Architecture Verification
<verified component hierarchy; deviations from 01-overview>
```

Rule: every claim cites evidence (test counts, file paths, screenshots); "Passed with Issues" is honest and expected (hex-di precedent, `verifications/final-verification.md`).

## T-11. Feature file header + scenario (stage 04)

```gherkin
# BDD-FNN — <Use case / toolchain area> (PRD §n)
@UC-X @phase:pilot @REQ-EL-001
Feature: <business capability name>
  <One-sentence invariant in business terms.>

  Rule: <business rule, one per Rule>
    @BDD-Snn @cmd:check @verdict:PROVEN @oracle:proof @EV:invariant-report @criticality:high
    Scenario: <business statement as title>
      KPI [KPI-xx]; evidence [GXP-xx]
      Given <executable precondition, business language>
      When <the one action>
      Then <the one business outcome>
```

Full conventions (five-anchor tags, verdict vocabulary, Scenario Outline/Examples rules, anti-patterns BDD-AP1…AP9) are owned by `EL-COUNCIL-04-BDD` §3/§7 — that artifact governs; this template only shows the skeleton.

## T-12. Registry `index.yaml` (every `spec/` subdirectory)

```yaml
kind: behaviors            # behaviors | decisions | process | components | subset
package: effect-lean
infix: EL
entries:
  - id: "BEH-EL-001"
    file: "01-extraction.md"
    title: "01 — Extraction"
```

Decisions add `status:` per entry (including qualifications like `Accepted — narrows ADR-EL-024`). The registry is authoritative; disk↔registry mismatch is a verification failure (qadi `spec/process/index.yaml`, `decisions/index.yaml`).

## T-13. Inspection record (`inspections/*.yaml`, GXP-FI gates)

```yaml
inspection: GXP-FI-02
artifact: proof/Spec/PaymentIdempotency.lean
revision: 8a31f6c
date: 2026-09-22
moderator: <identity>
attendees: [<identity>, <identity>]
urs: [GXP-URS-01, GXP-URS-06]
defects:
  - id: D-01
    location: "proof/Spec/PaymentIdempotency.lean:41"
    severity: major        # major | minor
    type: omission         # omission | incorrect | ambiguous | inconsistent | extraneous
    description: "<what is wrong, precisely>"
    action: "<rework instruction; change-control flag if spec-scoped>"
    owner: <identity>
    status: open           # open | reworked | verified | deferred-by-change-control
metrics:
  loc: 210
  prep_hours: 4.5
  meeting_hours: 1.5
  defects_major: 1
  defects_minor: 3
  defect_density: 19.0     # defects/KLOC → KPI trend
```

Verbatim from `EL-COUNCIL-06` §9; defect density feeds `../10-cross-cutting/measurement.md`.

## T-14. CAPA / deviation record (`evidence/capa/*.yaml`)

```yaml
capa: GXP-CAPA-2026-0003
opened: 2026-09-22
trigger: proof-regression   # policy-ci-failure | proof-regression | inspection | qualification | audit
invariant: PaymentIdempotency
classification: critical
transition: "PROVEN -> UNPROVEN"
containment:
  mergeBlocked: true
  claimsQuarantined: [PaymentIdempotency]
impactAssessment:
  sourceChange: "src/payment.ts:42"
  affectedIrNodes: 2
  theoremDependencies: 3
rootCause:
  category: implementation-defect  # implementation-defect | tool-defect | spec-weakening | contract-drift | dependency-change
  description: "<what actually happened>"
correctiveAction:
  changeControl: "PR #104"
  kernelRecheck: "PROVEN @ rev <sha>"
preventiveAction:
  inspectionChecklist: "<checklist item added>"
effectivenessCheck:
  cleanRuns: 10
  mergedPrs: 5
closure:
  signedBy: <identity>
  evidence: GXP-EV-2026-0011
```

Verbatim from `EL-COUNCIL-06` §7. A proof regression on a `critical` invariant can never be closed by policy edits — closure is implementation fix + kernel re-acceptance, or a spec-approval event with its own CAPA.

## T-15. CCR register row (`spec/README.md` → Document history)

```markdown
| CCR-EL-014 | 2026-10-01 | **<Bold one-line headline of the change.>** <One paragraph:
what changed, what defect or decision motivated it, what now prevents the class.
Cite affected BEH/INV/ADR/REQ ids and the gates updated.> |
```

Style rule: the register is a forensic log, not a changelog — qadi's entries name the defect, the mechanism that let it ship, and the gate that now catches it (see `../qadi/spec/README.md` CCR-QD-052/057/058/059 for the register's voice). Register coverage is script-enforced (`check-ccr`, artifact 07 SPD-C1 #9).

## T-16. Fixture provenance row (`fixtures/provenance/<path with _ for />.md`, a file for each)

```markdown
| Fixture | Kind | Owning IDs | Determinism notes | Born via |
|---|---|---|---|---|
| `negative/promise-race.ts` | negative | BDD-S25, BDD-S30 | fixed clock; no network | planned (S25 automation) |
```

Rules (artifact 07 SPD-F2): every fixture traced to ≥1 scenario/DoD id, both directions checked; born only via the two promotion paths (planned-with-scenario, promoted-from-PBT-shrink).
