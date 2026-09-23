# Effect Lean Harness — the development process playbook

> **Document ID:** HARNESS-00-INDEX · **Version:** 0.1 · **Date:** 2026-09-22 · **Status:** Baseline · **Upstream:** EL-COUNCIL-07-SPECS, EL-COUNCIL-04-BDD, EL-COUNCIL-06

This directory is the distilled, evidence-cited process for building Effect Lean: how an idea becomes a specification, how a specification is validated and gap-checked, how behavior testing and implementation are driven against it, and how documentation is produced without drifting. Every practice cites its grounding from four evidence classes — roster personas (`.agents/`), precedent observations (`../qadi/`, `../hex-di/`, read 2026-09-22), in-repo council decisions (artifacts 04–07), and PRD requirements (body numbering).

Provenance: produced from the multi-agent research pass of 2026-09-22 (12 parallel writers over the qadi/hex-di precedent studies, the 100-persona roster, and council artifacts 01–07). The normative decision record for the authoring system is `.reports/council/07-specs-docs-authoring.md`; this harness is its stage-level elaboration.

## The lifecycle

```mermaid
flowchart LR
    A["01 IDEA"] --> B["02 SPEC WRITING"]
    B --> V{"03 VALIDATION<br/>Fagan + completeness"}
    V -- pass --> D["04 BEHAVIOR TESTING"]
    D --> E["05 IMPLEMENTATION<br/>+ proofs"]
    E --> G{"pnpm check<br/>+ proof gate"}
    G -- "UNPROVEN" --> A
    G -- pass --> F["06 DOCS WRITING"]
    E -. "same-change rule" .-> B
    F -. "projection, never fork" .-> B
```

Stages loop; validation is continuous; every stage emits evidence. Full model: [00-process-model/README.md](./00-process-model/README.md).

## Map

| Path | What it holds | Practices |
|---|---|---|
| [00-process-model/](./00-process-model/README.md) | The loop, the gates, the spine; roles; loop-back obligations; reading guide | MODEL-D1..D3, L1..L6 |
| [01-idea/](./01-idea/README.md) | Idea capture, three-amigos discovery, scope discipline, decision seeding, GQM framing, not-claims at birth | IDEA-P1..P10 |
| [02-spec-writing/](./02-spec-writing/README.md) | URS/SCR discipline, behavior docs, invariants, ADR lifecycle, component spec sets, ID allocation, normative language | SPEC-P1..P12 |
| [03-spec-validation/](./03-spec-validation/README.md) | Fagan protocol, defect taxonomy, traceability asymmetry, gap registers, assumption register, not-claims | VAL-P1..P9 |
| [04-behavior-testing/](./04-behavior-testing/README.md) | 7-tier pyramid, BDD machinery, SharedWorld, fixtures, PBT supplement, mutation gates, flake policy, spec-first TDD synthesis | TEST-P1..P13 |
| [05-implementation/](./05-implementation/README.md) | Spec-normativity, conformance mechanics, impact assessment, proof obligations, correspondence & differential, gap detection (incl. the fail-open case study) | IMPL-P1..P15 |
| [06-docs-writing/](./06-docs-writing/README.md) | Same-change authoring, taxonomy, reading tiers, executable docs, phase/status pattern, honesty furniture | DOCS-P1..P11 |
| [10-cross-cutting/traceability.md](./10-cross-cutting/traceability.md) | The ID spine URS→FR→DS→BDD→KPI→Evidence; who writes which link when | TRACE-P1..P10 |
| [10-cross-cutting/evidence-gxp.md](./10-cross-cutting/evidence-gxp.md) | ALCOA+ evidence layer, EV records, audit trail, CAPA, not-claims | EV-P1..P10 |
| [10-cross-cutting/measurement.md](./10-cross-cutting/measurement.md) | GQM-or-delete, baselines before targets, measurement honesty, SPC, experience factory | MEAS-P1..P11 |
| [10-cross-cutting/change-control.md](./10-cross-cutting/change-control.md) | CCR register discipline, ADR lifecycle, change pipeline, changeset/CCR separation, append-only rules | CC-P1..P8 |
| [20-appendices/templates.md](./20-appendices/templates.md) | Copy-paste skeletons for all 16 artifact classes (T-1…T-16) | — |
| [20-appendices/checker-catalog.md](./20-appendices/checker-catalog.md) | Every machine check: effect-lean gate inventory, qadi's 24-step precedent, hex-di CI mapping | — |
| [20-appendices/evidence-catalog.md](./20-appendices/evidence-catalog.md) | 103 verified precedent paths + 16-row failure archaeology index | — |
| [20-appendices/roster-map.md](./20-appendices/roster-map.md) | Persona → stage → practice reverse index | — |

## Reading paths

- **Starting a feature or component**: [01-idea](./01-idea/README.md) → [02-spec-writing](./02-spec-writing/README.md) → [templates](./20-appendices/templates.md) → [traceability](./10-cross-cutting/traceability.md) (ID allocation).
- **Reviewing a change**: [05-implementation](./05-implementation/README.md) per-change checklist → [checker-catalog](./20-appendices/checker-catalog.md) (what the machine checks).
- **Onboarding an AI agent**: this README → [00-process-model](./00-process-model/README.md) → [02-spec-writing](./02-spec-writing/README.md) → [03-spec-validation](./03-spec-validation/README.md) → [checker-catalog](./20-appendices/checker-catalog.md) → [evidence-catalog](./20-appendices/evidence-catalog.md).
- **Preparing an audit**: [evidence-gxp](./10-cross-cutting/evidence-gxp.md) → [03-spec-validation](./03-spec-validation/README.md) → [10-cross-cutting/change-control.md](./10-cross-cutting/change-control.md).
- **Asking "why does this rule exist"**: the practice's precedent citation → [evidence-catalog](./20-appendices/evidence-catalog.md) failure archaeology index → [roster-map](./20-appendices/roster-map.md) for the persona authority.

## Conventions

- **Evidence classes** (cited inline everywhere): `@.agents/NNN-slug.md` (persona practice) · `../qadi/…`, `../hex-di/…` (precedent observation, including failure archaeology) · `BDD-*`, `GXP-*`, `SPD-*`, `KPI-*` (council artifact decisions) · `PRD §n` (requirements, body numbering).
- **Practice IDs** are stage-prefixed (`IDEA-P3`, `SPEC-P11`, …) and stable; cite them, do not renumber.
- **Doc IDs**: `HARNESS-<NN>-<SLUG>` in each file's header blockquote.
- **Changes to the harness** follow its own medicine: normative edits get a dated correction note in the file and are recorded via the change-control discipline ([10-cross-cutting/change-control.md](./10-cross-cutting/change-control.md)); precedence on conflict: council artifacts (04–07) govern over harness elaborations; PRD governs over both.
- **Machine checks for this tree**: run `node scripts/check-harness.mjs` — it verifies that every relative markdown link target resolves and every file has balanced CommonMark code fences, failing with a `file:line:` violation list otherwise. Latest run (16 markdown files scanned): 63 relative link targets checked, 0 unresolved; 0 files with unbalanced fences (checker-catalog rows SPD-C1 #1–#3 apply to `.harness/` as-is).
