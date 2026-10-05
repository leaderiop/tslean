---
id: T-CHK-20
title: "An empty tuple type `[]` or literal never loses the program: contain the trust scan's type query and refuse the one declaration by kind"
phase: CHK
lane: front
status: claimed
owner: impl-T-CHK-20
claimed_at: 2026-10-05T13:12Z
size: S
priority: critical-path
depends_on: [T-CHK-06]
human_gate: null
touches:
  - "packages/front/src/trust.ts"
  - "packages/front/test/empty-tuple.test.ts"
  - "packages/front/test/fixtures/empty-tuple/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.19]
fulfils: []
relates: [T-CHK-04, T-CHK-06, T-CHK-13]
---

# T-CHK-20 — An empty tuple never loses the program

> **Filed 2026-10-05 under PROTOCOL §6.5** (`[claude-filer21]`), from the T-CHK-06 round-1 review.

## Goal
`export function emptyLit(): [] { return [] }` (and `const e: [] = []` in a body) no longer makes `extractProgram` throw. The one declaration is refused by kind (or extracted, if T-CHK-06's tuple admission already covers `[]`); every sibling declaration of the same program is still extracted.

## Why
`extractProgram` throws `the checker panicked on a query whose answer the lowering needs` from `certain` (`packages/front/src/tsapi.ts:283`), called by the walk of `scanAnyTypedValues` (`packages/front/src/trust.ts:72`) on the `adapter.typeAt(node)` query for the `[]` expression node. The whole program is lost (siblings included), the failure class T-CHK-04's containment rule exists to prevent (D-09 enforcement (ii)): a contained native read that panics is refused or leaves the fragment identical, never a throw out of the pipeline.

## Findings addressed
- C09.19: closed.

## Decision
- D-09 enforcement (ii) and T-CHK-04's `certain` rule.

## Read first
- `packages/front/src/trust.ts` (`scanAnyTypedValues`, how import clauses are contained and skipped), `packages/front/src/tsapi.ts` (`certain`, `typeAt`, `containFailure` usage).
- T-CHK-06 handoff (the tuple audit table: is `[]` an admitted type?).

## Deliverables
- **`trust.ts`:** the scan contains the panicking `typeAt` query for a node (skip that node as it does for import clauses) so the scan never throws. The declaration holding the node is refused by a located diagnostic of the existing kind for a value the type mapper cannot map, or extracted when `[]` is admitted by T-CHK-06; it must never be silently scanned as "no `any`-typed value" when the query panicked (that would be a soundness hole in the trust scan): a skipped node is recorded as an unknown, and an unknown makes the declaration refused. If the right fix is in the checker query instead (`typeAt` for an empty array literal), make it in `tsapi.ts` through a PROTOCOL §6.3 amendment with the V8 ordering edges added in the same commit.
- **Tests (`empty-tuple.test.ts`, fixture `empty-tuple/`):** one source with a sibling declaration `ok(): number { return 1 }` and `emptyLit(): [] { return [] }`, and a second with `const e: [] = []` in a body of `bodyLit`: `extractProgram` returns, `ok` is extracted, the `[]` declaration is refused by kind (assert the code and the declaration id, not a message substring).
- The sweep fixtures for the same inputs are added by T-CHK-13 (it depends on this task).

## Instructions
1. Reproduce both inputs; record the stack.
2. Fix the trust scan (or the query); keep every other `adapter.typeAt` read `certain`-wrapped (the source scan in `lower-panic.test.ts` stays green; extend its BARE/UNREACHED lists only with a stated reason).
3. Add the tests; run mutations: remove the containment (both inputs must fail by name); make a skipped node count as "no any" (the refusal assertion must fail).

## Tests replaced (deleted / moved)
- **New at the interface:** `empty-tuple.test.ts`.
- **Deleted (waste):** none.
- **Kept unchanged (regression guards):** `lower-panic.test.ts` source scan, the trust-scan tests.

## Acceptance criteria
- [ ] Both inputs: `extractProgram` does not throw, the sibling is extracted, the `[]` declaration is refused by kind — `pnpm vitest run packages/front/test/empty-tuple.test.ts`.
- [ ] Mutation results recorded (containment removed; skipped node treated as clean).
- [ ] Goldens, corpus and census `cmp` byte-identical.
- [ ] `node scripts/check-plan.mjs` exits 0.

## Out of scope
- The panic-sweep fixtures for the empty tuple: T-CHK-13.
- Admitting `[]` as a type if T-CHK-06 does not: T-CHK-06.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
