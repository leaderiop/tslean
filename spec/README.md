# Effect Lean — Specification

> **Document Control**
>
> | Property       | Value |
> | -------------- | ----- |
> | Document ID    | EL-00 |
> | Revision       | 1.0 |
> | Effective Date | 2026-09-22 |
> | Status         | Effective |
> | Author         | Effect Lean Engineering |
> | Classification | Functional Specification — Master Index |
> | Change History | 1.0 (2026-09-22): Initial specification scaffold (DP-0, EL-COUNCIL-07-SPECS §11); CCR-EL-001 recorded. |

---

This specification is **normative**. Code follows it; where they disagree, one of them is a defect.

Every rule that can be checked mechanically is checked by the merge gate `pnpm check` (see [Definitions of Done](./process/definitions-of-done.md)); CI runs that command and nothing else. Gates that do not exist yet are recorded in the DoD's planned-gates table with their trigger — a gate that is described but not executed is worse than no gate, and a gate that is planned is not claimed as running.

## Contents

### Foundations

| Document | Purpose |
| -------- | ------- |
| [User Requirements](./urs.md) | SCR-formed user requirements, seeded from the assurance case (GXP-URS-01..12) |
| [Invariants](./invariants.md) | Properties that hold for every execution, and the mechanism that enforces each |
| [Traceability](./traceability.md) | The chain: requirement → spec → scenario → KPI → evidence |
| [Glossary](#glossary) | Not yet authored — lands with the first behaviors (DP-1) |

### Process

| Document | Purpose |
| -------- | ------- |
| [Requirement Identifier Scheme](./process/requirement-id-scheme.md) | ID allocation and cross-reference obligations |
| [Definitions of Done](./process/definitions-of-done.md) | The merge gate, the per-change checklist, planned gates |

### Registries

`behaviors/`, `decisions/`, `components/`, `subset/`, `process/` each carry an `index.yaml` — the authoritative list. A file on disk but not in the registry, or the reverse, fails `pnpm check` (DoD 1). All five are empty or seed-only at DP-0; that is the honest state, recorded here rather than padded.

### Design-stage record

Council artifacts (`.reports/council/01..07`), the BDD corpus (`.reports/bdd/features/`, migrated to `../../features/`), the inspection records (`.reports/review/`), and the process playbook (`.harness/`) are the design-stage archive. The living normative documents live here; where this tree and an artifact disagree, this tree wins and the disagreement is a defect to record via a CCR (SPD-A4).

## Reading order

New to the program: [User Requirements](./urs.md) → [Traceability](./traceability.md) → [Definitions of Done](./process/definitions-of-done.md).
Reviewing a change: [Definitions of Done](./process/definitions-of-done.md) per-change checklist → [Traceability](./traceability.md).

## Glossary

Not yet authored (DP-1, with the first behaviors). Terms of art are currently defined where they are introduced; this section is a registered gap, not an oversight.

## Document history

| CCR | Date | Change |
| --- | ---- | ------ |
| CCR-EL-001 | 2026-09-22 | **DP-0 authoring scaffold; three council ratifications applied.** (1) OP-1: artifact 04 BDD-D5 amended — use-case features (F01–F06) execute as real Gherkin via `@effect-cucumber/vitest` with a SharedWorld; toolchain features (F07–F10) keep the deterministic step-map runner; the fixed step-map, exit-code truth, and determinism rules are unchanged (`features/README.md` is the executor record). (2) OP-2: URS namespace stays `GXP-URS-*` — zero migration, artifact 06 §2 citations remain valid; the scheme doc declares it the canonical URS series. (3) OP-3: `PRD.md` §1–§28 hierarchy sketch demoted to an unnumbered outline inside a text fence; body numbering is the only citation target; all 178 numbered headings are now unique. Also: `spec/` tree scaffolded (this document, URS seeded from artifact 06 §2, ID scheme, DoD), four machine gates implemented as `pnpm check` + CI (DoD 1–4), BDD corpus migrated to `features/` with `@REQ-EL-001..010` tags, `fixtures/` layout created. Gates deferred under the anti-scope rule are listed with triggers in the DoD planned-gates table. |
