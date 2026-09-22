# Invariants

> **Document Control**
>
> | Property       | Value |
> | -------------- | ----- |
> | Document ID    | EL-INV |
> | Revision       | 1.0 |
> | Effective Date | 2026-09-22 |
> | Status         | Effective |
> | Author         | Effect Lean Engineering |
> | Classification | Functional Specification |
> | Change History | 1.0 (2026-09-22): Initial scaffold — zero invariants, format contract declared (CCR-EL-001). |

---

An invariant is a property that holds for **every execution**, stated together with the mechanism that enforces it. An invariant nobody enforces is a wish (qadi precedent); a bare property statement without **Enforcement** is an inspection defect (Fagan type: omission).

## Entry format

```markdown
## INV-EL-0NN: <property name>
<One-line property statement.>
**Source**: <file + mechanism that structurally enforces it>
**Implication**: <the defect class it forecloses>
**Enforcement**: <test / property / REQ-EL scenario / gate script>
**Related**: [BEH-EL-0NN](./behaviors/NN-*.md), [ADR-EL-0NN](./decisions/NNN-*.md)
```

## Invariants

None yet. The first invariants land with the first behavior docs (DP-1) — likely candidates from the seeded URS: extraction determinism (byte-identical output, URS-04/S26), refusal-without-model (no Lean artifact for unsupported constructs, URS-03/S25), and proof-gate totality (every protected invariant checked per commit, URS-12/S33–S35). Candidates are recorded here so they are visible, but they are **not** invariants until they carry Source/Implication/Enforcement and an ID.
