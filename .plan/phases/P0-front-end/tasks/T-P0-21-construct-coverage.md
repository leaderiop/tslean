---
id: T-P0-21
title: "Construct-coverage table (TSL-C4)"
phase: P0
lane: front
status: review
owner: omp-lean-p1-06
claimed_at: 2026-09-27T21:25Z
size: M
priority: normal
depends_on: [T-P0-08]
human_gate: null
touches:
  - "spec/components/016-construct-coverage.md"
  - "spec/components/index.yaml"
  - "spec/README.md"
  - "packages/front/test/construct-coverage.test.ts"
kpis: [TSL-C4]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-124
---

# T-P0-21 — Construct-coverage table (TSL-C4)

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-08](T-P0-08-lower-functions-modules.md)
> **Unblocks:** [T-P0-EXIT](T-P0-EXIT-p0-exit.md)

## Goal

`spec/components/016-construct-coverage.md` lists every TS syntax and type construct (from `SyntaxKind` statement/expression/type kinds) with its status (modelled → TSIR node, refused → `TSL-E` code, not applicable), and a test asserts that every `SyntaxKind` the lowering can meet appears in the table.

## Why

TSL-C4 (construct coverage) replaces the 124 idiom-level subset rules with one row per construct (09 G-C). It's due at P0.

## Read first

- `node_modules/typescript/dist/ast/*.d.ts` (`SyntaxKind`)
- [CONVENTIONS §5](../../../CONVENTIONS.md)

## Deliverables

- the spec doc + the coverage test + a CCR row

## Instructions

1. Generate the skeleton from `SyntaxKind` with a scratch script, then fill it in by hand.

## Acceptance criteria

- [x] `pnpm vitest run packages/front/test/construct-coverage.test.ts` passes
- [x] spec gates exit 0
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Keep it a table of constructs, never of project idioms.

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-27T22:05Z · omp-lean-p1-06 · in-progress -> review
- Did: `spec/components/016-construct-coverage.md` (new, EL-COMP-016 revision 1.0): the
  construct coverage table — 87 rows across the three sections the lowering can meet:
  21 statement kinds, 44 expression kinds, 22 type kinds; each row carries the construct's
  SyntaxKind name, its v0 status (modelled / refused (TSL-Exxx) / n/a), and the lowering
  target or refusal code. Generated the skeleton from the runtime SyntaxKind enumeration
  (statement/expression/type name buckets via a scratch script per instruction 1), then
  filled every status from the actual lowering behavior: stmt.ts dispatch (let, expr, if,
  loops, forOf, break/continue, return, switch, labeled, throw, try, yield refusals,
  declarations), expr.ts dispatch (literals, identifiers, field/index/call chains,
  type-directed operators, type tests, lambdas, casts, refusals), and the mapper's type
  rules (records, unions, functions, arrays, tuples, refusals). Registered EL-COMP-016 in
  spec/components/index.yaml and CCR-EL-124 at spec/README.md revision 1.128 (1.127
  consumed by T-P0-09's CCR-EL-122), cited in EL-COMP-016's Change History.
  `packages/front/test/construct-coverage.test.ts` (new, 6 tests): parses the 016 table,
  asserts every listed construct is a runtime SyntaxKind member, every status is in the
  {modelled, refused, n/a} vocabulary, every refusal names a registered TSL-E code, every
  lowering-dispatched kind (the 62-kind list from lower/expr.ts and lower/stmt.ts) has a
  row, and every dispatched kind exists in the runtime enumeration.
- Acceptance:
  - "`pnpm vitest run packages/front/test/construct-coverage.test.ts` passes": 6 passed (6).
  - "spec gates exit 0": `node spec/scripts/check-registries.mjs` → 5 registries OK;
    `node spec/scripts/check-links.mjs` → 148 active links OK; `node spec/scripts/check-ccr.mjs`
    → 123 registered, 123 cited, coverage OK.
  - "`pnpm check` exits 0, PROTOCOL §7 DoD": `pnpm check` exit 0; `node scripts/check-plan.mjs`
    exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `pnpm exec tsc -p
    packages/tsconfig.json` exit 0; full front suite 114 passed (114, 11 files); diff
    confined to touches (the 016 spec, the index, spec/README.md, the coverage test);
    deterministic: no generator committed (the scratch SyntaxKind dump was ephemeral, the
    table is hand-curated).
- Evidence: branch `tsl/T-P0-21-construct-coverage`; commits `fc84c00` (in-progress),
  `6d1effc` (spec + test + CCR-EL-124), and the review flip.
- Deviations: none.
- Open: none.
- Next: T-P0-EXIT cites the coverage table for TSL-C4 (gate row 1d); new constructs land a
  row in the same change that models or refuses them.
