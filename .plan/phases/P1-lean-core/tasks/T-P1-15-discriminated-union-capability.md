---
id: T-P1-15
title: "Recursive and Schema-derived discriminated unions map to TSIR"
phase: P1
lane: lean
status: claimed
owner: omp-proc-m0-06
claimed_at: 2026-09-28T08:30:00Z
size: L
priority: normal
depends_on: [T-P1-14]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/union-capability.test.ts"
  - "spec/components/009-discriminated-unions.md"
  - "spec/README.md"
kpis: [TSL-C1]
adrs: [ADR-EL-003]
evidence: []
ccr: CCR-EL-134
---

# T-P1-15 — Recursive and Schema-derived discriminated unions map to TSIR

> **Status:** `claimed` · **Size:** L · **Lane:** lean · **Priority:** normal
> **Depends on:** [T-P1-14](T-P1-14-checker-hardening.md)
> **Unblocks:** TSL-C1 re-measurement against the 40.8 % baseline

## Goal

The qadi census's top refusal class is TSL-E103 (unmappable union) with 73 declarations, dominated by two shapes the v0 mapper cannot name even though the dialect HAS the target form (tagged records + enum refs):
1. **Recursive discriminated unions** (qadi `Matcher`, `Predicate`: `_tag`-tagged members whose fields reference the union itself) — the members' recursive fields must map to `ref(own union id)`, mirroring how interfaces self-reference.
2. **Schema-derived unions** (`export type ValueRef = typeof Schema.Union([...]).Type`) — the alias target is an indexed access on a `Schema.Union` call; the call's arguments list the `Schema.Struct` members with literal `_tag` fields and can be mapped from syntax.

Every mapped union carries a discriminant guarantee: every member has a literal `_tag` (or the union refuses as before). Non-discriminated unions keep refusing per 08 D-10.

## Why

E103 is the top refusal class in the P0-exit census (73 of 517 unextracted declarations; Policy 21, Matcher 18, Predicate 12). The P0-exit evidence chain names TSL-C1 re-measurement (baseline 40.8 %) as the P1 frontier.

## Read first

- `.reports/tsl/census/qadi.json` (the E103 distribution)
- [08 D-10](../../../../.research/08-review.md) (non-discriminated unions stay refused)

## Deliverables

- `mapDiscriminatedUnion` v2: self-referencing member fields map to the union's own ref; `Schema.Union`-derived alias targets expand from the call's syntax
- negative tests: non-discriminated and mixed unions refuse unchanged; recursive + Schema-derived unions map (fixture in `packages/front/test/fixtures/union-capability/`)
- census re-run: E103 count before/after in the handoff

## Instructions

1. Register the union's name → decl id BEFORE mapping members (the type mapper's pass-1 pattern), so recursion terminates at the ref.
2. For `typeof X.Type` alias targets, resolve `X` to its `Schema.Union([...])` initializer and map the members from the call's node syntax; a member without a literal `_tag` refuses (TSL-E103 stays).
3. No new diagnostic codes: the refusals keep TSL-E103 with sharper details.

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/union-capability.test.ts` passes (recursive + Schema-derived positive; non-discriminated negative)
- [ ] census re-run: E103 strictly below 73, before/after in the handoff
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- A recursive union mapped without the pre-registered ref re-expands forever — the pass-1 ref registration is the whole trick.
- `Schema.Union` members can be nested calls (`Schema.Struct`) or identifiers; map the literal-tagged struct shapes, refuse the rest.

## Out of scope

- General (non-discriminated) unions — refused per 08 D-10
- Schema transforms/annotations beyond the member structs' literal fields

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
