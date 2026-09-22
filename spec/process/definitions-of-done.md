# Definitions of Done

> **Document Control**
>
> | Property       | Value |
> | -------------- | ----- |
> | Document ID    | EL-PROC-02 |
> | Revision       | 1.0 |
> | Effective Date | 2026-09-22 |
> | Status         | Effective |
> | Author         | Effect Lean Engineering |
> | Classification | Process Specification |
> | Change History | 1.0 (2026-09-22): Initial release — DP-0 gate set implemented (DoD 1–4), planned gates recorded with their DP-phase triggers per the anti-scope rule (EL-COUNCIL-07-SPECS §11). |

_Previous: [Requirement Identifier Scheme](./requirement-id-scheme.md)_

---

## Merge gate

`pnpm check` must pass. It runs, in order:

| # | Command | Gate |
| - | ------- | ---- |
| 1 | `node spec/scripts/check-registries.mjs` | Every `index.yaml` entry resolves on disk; no orphan `.md` outside its registry |
| 2 | `node spec/scripts/check-links.mjs` | Every relative markdown link in `spec/` and `.harness/` resolves (fenced/inline-code exempt; gitignored targets count as broken) |
| 3 | `node spec/scripts/check-doc-examples.mjs` | Every ```typescript fence in `spec/` compiles (syntax-level until DP-1 — recorded gap below) |
| 4 | `node spec/scripts/check-ccr.mjs` | Every `CCR-EL-NNN` citation resolves against the Document History register, both directions |

Toolchain gates (tsc, lint, vitest, BDD suite, proof gate, mutation) enter this chain as the packages they protect land — each has a trigger in the planned-gates table below, never scaffolded empty.

**CI runs this command and nothing else** — `.github/workflows/check.yml`. A workflow enumerating its own steps would be a second definition of done, and this table would drift from it (qadi CCR-QD-036: the workflow was added with exactly this rule). Adding a gate means editing `package.json`'s `check` script and this table together; `check-dod-table` (DP-1) will enforce that equality mechanically. Gate numbers are appended, never inserted — they are cross-reference anchors (SPD-C5).

### Recorded gaps (dated, per VAL-P7 — a standing gap is recorded, not discovered)

- **DoD 3 is syntax-level.** `check-doc-examples` runs `ts.transpileModule` with diagnostics (catches syntax errors and undeclared-fence mistakes) but not type-level compilation: there are no package types to check against until the toolchain exists. Upgrade trigger: first workspace package with exportable types (DP-1). Precedent for the honesty: qadi recorded `pnpm format:check` failing 207/376 files as a dated standing gap rather than hiding it.
- **BDD suite is not in the chain.** The cucumber harness (use-case layer) and the step-map runner (toolchain layer) land with the pilot-application fixtures; the `features/` tree is migrated and tagged but not yet executed. Trigger: first `fixtures/worlds/` builder + effect + vitest workspace deps (DP-0 close / DP-1 start).

## Planned gates (anti-scope rule: added only when the artifact they protect exists)

| DoD n (reserved) | Gate | Protects | Trigger |
| ---------------- | ---- | -------- | ------- |
| 5 | `check-traceability.mjs` | ID scheme obligations 2/3/7 (REQ tags, URS double-ref, INV/ADR rows) | First BEH/INV entries authored (DP-1) |
| 6 | `check-api-surface.mjs` | `spec/overview.md` names every export | First public package (DP-1) |
| 7 | `check-verdicts.mjs` | `report.json` status/gate equals scenario anchors (BDD-D6) | `effect-lean check` CLI exists (DP-1) |
| 8 | `check-prd-anchors.mjs` | Every `PRD §n` citation resolves uniquely (post OP-3 reconciliation this should hold; the checker makes it hold permanently) | DP-1 |
| 9 | `check-dod-table.mjs` | This table equals the `check` script chain | First gate addition after DP-0 (DP-1) |
| 10+ | `stryker run` per package | Mutation score ≥ 80 | First src package (DP-1) |
| — | `features` BDD suite | Use-case scenarios execute | fixtures/worlds + deps (DP-0 close) |

## Per-change checklist

- [ ] Behaviour change is reflected in the relevant `spec/behaviors/*.md` — in the same change (qadi AGENTS §11 rule; `.harness/05-implementation/` IMPL-P set).
- [ ] A new constraint has an invariant in `invariants.md` naming its enforcement mechanism.
- [ ] A new design choice with a real alternative has an ADR; narrowing recorded in both ADRs' Status and `decisions/index.yaml`.
- [ ] New identifiers appear in `traceability.md` and the directory `index.yaml`.
- [ ] New user-visible behaviour has a Gherkin scenario tagged `@REQ-EL-NNN` with the five anchors (EL-COUNCIL-04-BDD §3).
- [ ] New/changed fixtures are listed in `fixtures/README.md` (provenance table, both directions).
- [ ] PR flags set where applicable: specification / contract / proof / generated-model changed (PRD §115).
- [ ] A normative spec edit carries a `CCR-EL-NNN` register row (DoD 4 enforces the citation).

## What "done" excludes

A requirement is not done because code exists that appears to satisfy it. It is done when a test would fail if the behaviour regressed — and, for this program, when the proof gate accepts its invariant and the evidence record exists (qadi `definitions-of-done.md`; `.harness/04-behavior-testing/` TEST-P set).

## Coverage policy

Thresholds will be configured to **fail the run**, not to be reported for someone to notice. Where coverage highlights an uncovered branch, the first question is whether the branch should exist — qadi simplified code twice instead of testing it (qadi precedent; adopted as policy, not anecdote).
