---
id: T-P1-18
title: "Type declarations collected before lowering (annotation-site resolution)"
phase: P1
lane: lean
status: claimed
owner: omp-proc-m0-06
claimed_at: 2026-09-28T12:20:00Z
size: M
priority: normal
depends_on: [T-P1-17]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/types.ts"
  - "packages/front/test/union-capability.test.ts"
  - "packages/front/test/fixtures/union-capability/"
  - "spec/components/009-discriminated-unions.md"
  - "spec/README.md"
kpis: [TSL-C1]
adrs: [ADR-EL-003]
evidence: []
ccr: CCR-EL-138
---

# T-P1-18 — Type declarations collected before lowering (annotation-site resolution)

> **Status:** `claimed` · **Size:** M · **Lane:** lean · **Priority:** high
> **Depends on:** [T-P1-17](T-P1-17-match-pipe-context-tag.md)
> **Unblocks:** TSL-C1 re-measurement

## Goal

DBG-MT evidence (T-P1-17): at a union-typed annotation site (`const subject = (path: string): ValueRef => …`) the mapper sees `typeName=undefined, idsHit=false, aliasHit=false` — because `collectTypeDecls`' alias/ids pre-pass runs only at `typeDeclarations` time, AFTER all lowering: during lowering the aliases map is empty and every union-typed annotation re-expands through checker constituents whose members hide their tags → `TSL-E103` (not discriminated). The fix: collect each file's type declarations BEFORE lowering it (the same ordering the mono planner contexts already use), so ids/aliases (incl. T-P1-15's union registrations) are live at annotation sites.

## Why

The residual 69 E103s are the largest attributed class after the panic fix; this ordering is their precise root cause.

## Read first

- `.reports/tsl/census/qadi.json`
- T-P1-17's handoff (DBG-MT evidence)

## Deliverables

- buildProgram collects `collectTypeDecls(types, [file])` before `lowerModuleDeclarations` per file
- annotation-site test: a function annotated with a T-P1-15 union alias extracts (no E103)
- census re-run: E103 before/after; if net movement requires the P2 unknown model, that is recorded per §13

## Instructions

1. Idempotence: collectTypeDecls re-runs must stay cheap and identical (the decl/ids caches are the contract).
2. The double collection (pre-lowering + the existing typeDeclarations call) must not change module.types content.

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/union-capability.test.ts` passes, including the new annotation-site test
- [ ] census re-run: E103 before/after in the handoff (deterministic artifact)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- The pre-lowering collection shares the context's decls/ids maps with the post-lowering call — a non-idempotent collection would double-register.
- Interfaces already resolve through the shared decls map — their behavior must not change.

## Out of scope

- The unknown/JSON model (P2)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
