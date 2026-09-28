---
id: T-P2-11-fleet-c
title: "Fleet batch c: JsonPredicates, GroupByHead+IterativeRoleNames, RecordUnknownWidening+NumberGuaranteed, FieldPathProject+PermissionProvenance proof ports"
phase: P2
lane: translate
status: claimed
owner: omp-proc-m0-06
claimed_at: 2026-09-28T14:20:00Z
size: L
priority: normal
depends_on: [T-P2-13, T-P1-10]
human_gate: null
touches:
  - "proof/TsLeanProofs/JsonPredicates.lean"
  - "proof/TsLeanProofs/GroupByHead.lean"
  - "proof/TsLeanProofs/IterativeRoleNames.lean"
  - "proof/TsLeanProofs/RecordUnknownWidening.lean"
  - "proof/TsLeanProofs/NumberGuaranteed.lean"
  - "proof/TsLeanProofs/FieldPathProject.lean"
  - "proof/TsLeanProofs/PermissionProvenance.lean"
  - ".plan/reports/P2-proof-port/T-P2-11-fleet-c.md"
kpis: [TSL-E3, TSL-S2]
adrs: [ADR-EL-011]
evidence: [EV-04, EV-11]
---

# T-P2-11-fleet-c — proof ports: JsonPredicates, GroupByHead+IterativeRoleNames, RecordUnknownWidening+NumberGuaranteed, FieldPathProject+PermissionProvenance

> **Status:** `claimed` · **Size:** L · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-13](T-P2-13-proofs-scaffold.md), [T-P1-10](../../P1-lean-core/tasks/T-P1-10-fixpoint-reasoning.md)
> **Unblocks:** [T-P2-11g](T-P2-11g-proof-port-g.md), [T-P2-11k](T-P2-11k-proof-port-k.md), [T-P2-11l](T-P2-11l-proof-port-l.md), [T-P2-11m](T-P2-11m-proof-port-m.md)

## Goal

The four fleet-c port slices (T-P2-11g/k/l/m) executed as one batch on one branch, sequential commits: every legacy theorem in the seven modules has a counterpart over the generated `TsLeanCorpus` model proved through `TsLean.Spec`, or is documented obsolete in `.plan/reports/P2-proof-port/T-P2-11-fleet-c.md` with the reason and (for Nat artefacts) the divergence witness.

## Why

The batch consolidates the four slices so the proof lane lands without worktree contention; the per-slice acceptance (lake build green, zero sorry/admit/axioms, TS-source behavior matched) applies per port.

## Read first

- the legacy proofs `proof/Proof/<Name>.lean`
- the generated modules `lean/TsLeanCorpus/`
- `lean/TsLean/Spec.lean`, `Examples/`

## Deliverables

- `proof/TsLeanProofs/<Name>.lean` for the seven modules (stubs filled; same theorem names where the statement survives)
- `.plan/reports/P2-proof-port/T-P2-11-fleet-c.md`: the consolidated legacy→new ledger

## Acceptance criteria

- [ ] `~/.elan/bin/lake build TsLeanProofs` exits 0
- [ ] `node scripts/check-lean-axioms.mjs TsLeanProofs` exits 0
- [ ] every theorem of the seven modules is listed in the report file
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Out of scope

- Effect-based proofs (P5)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
