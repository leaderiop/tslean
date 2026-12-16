---
id: T-P6-16
title: "A type parameter inside a type body maps through the instantiation's binding; an unbound one is refused at the use, naming the parameter and its generic"
phase: P6
lane: front
status: in-progress
owner: wf90-impl-T-P6-16
claimed_at: 2026-12-16T05:24:10Z
size: S
priority: normal
depends_on: [T-P6-02, T-P6-13, T-P6-15]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/type-parameters-in-bodies.test.ts"
  - "packages/front/test/fixtures/type-parameters-in-bodies/**"
  - ".reports/tsl/census/generality/**"
  - "fixtures/README.md"
  - "packages/front/test/lower-panic.test.ts"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: null
---

# T-P6-16 — A type parameter inside a type body maps through the instantiation's binding; an unbound one is refused at the use

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md), [T-P6-13](T-P6-13-generic-type-declarations.md)
> **Filed by:** T-P6-02, generality census construct gap **#10** — `TSL-E111` *unresolved substitution or type parameter*: 10 declarations in 1 library (zod 10) (`.reports/tsl/census/generality/report.md`, `census.json` `gaps[]`).

## Goal

TSL-E111 ("unresolved substitution or type parameter") fires when the type mapper meets a type parameter with no entry in `typeBindings`. In zod every row is a type parameter inside the body of a generic type alias (`OK<T> = { status: "valid"; value: T }`, `DIRTY<T>`, `SafeParseSuccess<Output>`, `Refinement<T>`, `Effect<T>`, `typeToFlattenedError<T, U>`) reached through a field or a union member. After T-P6-13 binds the parameters of an instantiated body, what remains is a parameter that is genuinely unbound at its use; it is refused there, and the detail names the parameter and the generic it belongs to, instead of the generic "unresolved substitution or type parameter".

## Why

The tenth construct gap, 10 declarations, and a checker type shape (ADR-EL-001 §Decision). The census shows it only in zod, the corpus's one checked TypeScript library with types of its own. The refusal names no parameter today, so a user cannot tell which binding is missing.

Census rows (first example per library, `census.json` → `gaps[].examples`):

- `zod@ca42965` `t:src/ZodError.ts#inferFlattenedErrors`: This type parameter is not instantiated: unresolved substitution or type parameter

## Read first

- [the generality census report](../../../../.reports/tsl/census/generality/report.md) and `census.json` (T-P6-02), the group's rows
- [T-P6-13](T-P6-13-generic-type-declarations.md) (instantiation, `typeBindings`)
- `packages/front/src/types.ts` (the `substitution`/`typeParameter` facts and the TSL-E111 site)
- [ADR-EL-001](../../../../spec/decisions/001-grow-by-constructs-not-idioms.md): the fix is the construct, for every program; no library-shaped recognizer (the `check-front-hygiene` idiom-name ban applies)

## Deliverables

- substitution types and type parameters inside instantiated bodies map through the bindings (a substitution type maps through its base after binding)
- a located refusal naming the unbound parameter and its generic
- tests

## Instructions

1. First re-run the census on `main` after T-P6-13 and record this group's remaining rows; that is the scope. If the group is empty, the task closes with that evidence and the regression tests of step 3.
2. A substitution type (the checker's form for a constrained type parameter in a conditional branch) maps through its binding, never through its constraint.
3. Tests: a type parameter in a field, in a union member and in a function-type parameter of an instantiated alias maps to the argument; an unbound one refuses with TSL-E111 whose detail names `T` and the generic.

## Acceptance criteria

- [ ] tests: the cases of Instruction 3 — `pnpm vitest run packages/front/test/<the type-parameter test>` → exit 0
- [ ] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the group's declaration count before and after, per library, and every other group that moved
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- Mapping a type parameter to its constraint is unsound (it silently widens the type): refuse instead.

## Out of scope

- Higher-rank type parameters (a generic function type as a field)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/type-parameters-in-bodies.test.ts`, `packages/front/test/fixtures/type-parameters-in-bodies/**`, `packages/front/test/types.test.ts`

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (re-filed, D-19)
- Re-filed by [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (owner-delegated panel, 2026-12-15: file-granular touches and shared hubs): `touches` set to the file-granular list of PROTOCOL §5.1; `depends_on` += T-P6-15 (§8.1 rule 3: same-function overlap, ordered, not shared). Reason (judge): Drops the shared `types.test.ts`. Add `depends_on` T-P6-15: substitution types are the checker's form inside the conditional branches that T-P6-15 starts mapping, so both change the same mapper path.
