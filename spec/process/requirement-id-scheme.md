# Requirement Identifier Scheme

> **Document Control**
>
> | Property       | Value |
> | -------------- | ----- |
> | Document ID    | EL-PROC-01 |
> | Revision       | 1.0 |
> | Effective Date | 2026-09-22 |
> | Status         | Effective |
> | Author         | Effect Lean Engineering |
> | Classification | Process Specification |
> | Change History | 1.0 (2026-09-22): Initial release. URS series fixed as `GXP-URS-*` (council ratification OP-2, CCR-EL-001) — artifact 06 §2 citations remain valid without a renumber map. |

_Previous: — | Next: [Definitions of Done](./definitions-of-done.md)_

---

## 1. Infix

All identifiers use the infix **`EL`** (Effect Lean), except the URS series which retains its `GXP-` prefix from the assurance case (ratified OP-2, CCR-EL-001): the assurance-case citations in `EL-COUNCIL-06` and `.harness/` stay valid, and one namespace (requirements) is deliberately shared between assurance case and specification.

## 2. Identifier Registry

| Prefix | Meaning | Defined in | Range | Status |
| ------ | ------- | ---------- | ----- | ------ |
| `GXP-URS-NN` | User requirement (SCR-formed) | `urs.md` | 01–12 seeded | **Canonical** (OP-2) |
| `NFR-EL-NNN` | Non-functional requirement | `urs.md` | unallocated | Registered |
| `BEH-EL-NNN` | Functional behavior requirement | `behaviors/NN-*.md` headings | unallocated | Registered |
| `INV-EL-NNN` | Runtime invariant | `invariants.md` headings | unallocated | Registered |
| `ADR-EL-NNN` | Architecture decision | `decisions/NNN-*.md` | unallocated | Registered |
| `REQ-EL-NNN` | BDD-testable acceptance requirement | `features/**/*.feature` tags | 001–010 seeded | Registered |
| `SPEC-EL-<slug>` | Component feature spec | `components/<slug>/` | unallocated | Registered |
| `MOD-EL-NNN` | Supported-subset adoption record (non-normative) | `subset/NN-*.md` | unallocated | Registered |
| `DoD n` | Definition-of-done gate number | `process/definitions-of-done.md` | 1– | Appended only |
| `CCR-EL-NNN` | Change control record | a file of its own in `spec/changes/` | 001– | Open |
| `EL-*` | Document ID | Document Control headers | — | — |
| `BDD-*`, `KPI-*`, `EV:*`, `GXP-*` (non-URS) | Owned by council artifacts 04/05/06 | `.reports/council/` | — | Linked, not redefined |

`MOD-EL-NNN` is the one series that asserts no verified behaviour — it records which constructs the supported subset can express and what the unexpressed ones would cost, so that intent has somewhere to live that is not the behaviour specification. A record becomes normative by acquiring `BEH`, `INV` and `REQ` identifiers in the ordinary way — never by being described in `subset/` (qadi precedent: "describing a capability cannot be mistaken for having verified one").

## 3. Allocation Rules

```text
REQUIREMENT: Identifiers are permanent. A withdrawn requirement retains its
             identifier and is marked "Withdrawn"; the number is never reused.
             Reuse would silently repoint every existing cross-reference and
             invalidate the traceability matrix.

REQUIREMENT: Identifiers are allocated contiguously within their series. Gaps
             are permitted only where an identifier has been withdrawn, and
             the withdrawal must be recorded.

RECOMMENDED: Allocate BEH-EL identifiers in blocks of eight per behavior file,
             so that later sub-requirements can be inserted without renumbering
             a neighbouring file.
```

## 4. Cross-Reference Obligations

Every identifier must participate in the traceability chain. Enforced today (DP-0) by the listed checker; the remainder land with `check-traceability` at DP-1 (see [Definitions of Done](./definitions-of-done.md) planned-gates table):

| # | Obligation | Enforced by | Since |
| - | ---------- | ----------- | ----- |
| 1 | Every `index.yaml` `file:` entry resolves on disk, and every non-README `.md` in a registry directory is registered | `check-registries` (DoD 1) | DP-0 |
| 2 | Every `@REQ-EL-NNN` tag in `features/**/*.feature` is defined in `traceability.md` §5 | `check-traceability` | DP-1 |
| 3 | Every `GXP-URS-NN` heading in `urs.md` appears ≥2 times (heading + §6 traceability row) | `check-traceability` | DP-1 |
| 4 | Every relative markdown link in `spec/` and `.harness/` resolves; fenced and inline-code content is exempt; gitignored targets count as broken | `check-links` (DoD 2) | DP-0 |
| 5 | Every ```typescript fence in `spec/` compiles (syntax-level at DP-0; type-level from DP-1) | `check-doc-examples` (DoD 3) | DP-0 |
| 6 | Every `CCR-EL-NNN` cited under `spec/`, `.harness/`, or `PRD.md` is registered, by a record in `spec/changes/` or in the history before the records, and every registered one is cited somewhere | `check-ccr` (DoD 4) | DP-0 |
| 7 | Every `INV-EL-NNN` / `ADR-EL-NNN` has a traceability row | `check-traceability` | DP-1 |
| 8 | Every `PRD §n` citation resolves to exactly one heading in `PRD.md` | `check-prd-anchors` | DP-1 |

## 5. Reference Syntax

Cross-references are relative markdown links whose text is the identifier:

```markdown
[INV-EL-001](../invariants.md#inv-el-001-<slug>)
[ADR-EL-001](../decisions/001-<slug>.md)
```

The anchor is the heading's GitHub slug, and it is **not verified** by any checker — the scripts check that the file resolves, never the fragment (qadi states the same limitation in its own scheme doc; we repeat the honesty rather than pretend otherwise: an anchor naming a nonexistent heading passes the gate, so examples must cite real ones). Mitigation: registry entries carry full titles and the RTM pairs each ID with its link.

Each `## BEH-EL-NNN` heading carries a reference blockquote directly beneath it:

```markdown
## BEH-EL-001: <Title>

> **Invariant:** [INV-EL-001](../invariants.md#inv-el-001-<slug>)
> **See:** [ADR-EL-001](../decisions/001-<slug>.md)
> **DoD:** [Merge gate](./definitions-of-done.md#merge-gate)
```

Each invariant carries a `**Related**:` line pointing back at the behaviors and ADRs that motivate it. The graph is navigable in both directions.

## 6. Directory Registries

Every specification subdirectory contains an `index.yaml`:

```yaml
kind: behaviors
package: effect-lean
infix: EL
entries:
  - id: "BEH-EL-001"
    file: "01-extraction.md"
    title: "01 — Extraction"
```

Decisions entries additionally carry `status:` (including qualifications such as `Accepted — narrows ADR-EL-0NN`, recorded in both ADRs). The registry is the authoritative list: a file present on disk but absent from `index.yaml` — or the reverse — is a verification failure (DoD 1). This is the mechanism the predecessor specifications lacked, which allowed orphaned documents to accumulate.

---

_Next: [Definitions of Done](./definitions-of-done.md)_
