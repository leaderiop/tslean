---
id: T-CHK-26
title: "A refused non-string enum refuses by kind in the type mapper, even when the enum is declared in the project"
phase: CHK
lane: front
status: in-progress
owner: wf-impl-T-CHK-26
claimed_at: 2026-11-29T10:00:51Z
size: S
priority: normal
depends_on: [T-CHK-11, T-CHK-13, T-CHK-24, T-CHK-25]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/types.test.ts"
  - "packages/front/test/types-detached.test.ts"
  - "packages/front/test/fixtures/types/**"
  - "packages/front/test/fixtures/expr/input.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.26]
fulfils: []
relates: [T-CHK-02, T-CHK-11, T-CHK-24]
---

# T-CHK-26 — a refused enum refuses by kind, before the declaration-id lookup

> **Filed 2026-10-05 under PROTOCOL §6.5** (`[filer-constraint]`), from the T-CHK-02 handoff note and a T-FLOW-11 review remark. Pre-existing on `main`; T-CHK-11 and T-CHK-24 touch `types.ts`, so this task follows both (V8).

## Goal
In the checker-type mapping path (`types.ts` `mapCheckerType`, ~line 915) consult `refusedEnums` before `ids`, so a refused non-string enum declared in the project maps to its `TSL-E114` diagnostic at every reference site and never to a `ref` whose declaration is absent.

## Why
`ids.get(typeName)` is read first and returns a `ref`; the `refusedEnums.has(typeName)` branch is only reached when the id is absent. A multi-member numeric enum declared in the project is refused at collection but its name can still be in `ids`, so `mapType` of a field of that type yields a `ref` to an unregistered declaration (the T-CHK-02 handoff records it: only a single-member enum collapses to a literal that re-refuses). No unsound effect was found (the holding record is refused with the enum at collection), but a dangling `ref` is an invariant violation that a later consumer can trip over.

## Findings addressed
- C09.26: closed (refusal by kind, ordering fixed, test added).

## Decision
- D-09 (the type mapper refuses by kind what it cannot model).

## Deliverables
- `types.ts`: move the `refusedEnums` check before the `ids` lookup (or drop the name from `ids` when the enum is refused at collection); keep the located `TSL-E114`.
- Tests (`types.test.ts`, `types-detached.test.ts`, fixture): a multi-member numeric enum, a heterogeneous enum and a `const enum`, each used as a record field, a function parameter and a union member; assert `TSL-E114` at the reference and no `ref` to an absent declaration (every `ref` in the mapped result resolves in `declarations`); a string enum and a single-member enum controls unchanged; the detached mode answers as a fresh context.

## Acceptance criteria
- [ ] The new rows fail on main and pass after — `pnpm vitest run packages/front/test/types.test.ts packages/front/test/types-detached.test.ts` → pass
- [ ] Mutation: restoring the old order is killed by a named test
- [ ] `node scripts/check-plan.mjs` exits 0; cheap gate (typecheck:packages, check-front-hygiene, generators --check, affected vitest)

## Pitfalls
- A TSIR golden or the digest may move if a program's refusal surfaces change; regenerate through the generators in D-11 order and justify.

## Out of scope
- Supporting numeric enums (not planned); alias-ordering of `aliases` (T-CHK-11).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
