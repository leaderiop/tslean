---
id: T-P6-15
title: "Conditional types resolve where the checker can resolve them (at concrete instantiations); a deferred conditional is refused, located, with its check type named"
phase: P6
lane: front
status: in-progress
owner: wf85-impl-T-P6-15
claimed_at: 2026-12-15T21:54Z
size: M
priority: normal
depends_on: [T-P6-02, T-P6-13]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/conditional-types.test.ts"
  - "packages/front/test/fixtures/conditional-types/**"
  - ".reports/tsl/census/generality/**"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: null
---

# T-P6-15 — Conditional types resolve where the checker can resolve them; a deferred conditional is refused, located, with its check type named

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md), [T-P6-13](T-P6-13-generic-type-declarations.md)
> **Filed by:** T-P6-02, generality census construct gap **#7** — `TSL-E105` *unresolved conditional type*: 20 declarations in 1 library (zod 20) (`.reports/tsl/census/generality/report.md`, `census.json` `gaps[]`).

## Goal

The type mapper refuses every type the checker flags `conditional` (`packages/front/src/types.ts`, "unresolved conditional type"). A conditional type whose check type is concrete is not deferred: the checker resolves it to a branch. After T-P6-13 instantiates generic type declarations, the mapper asks the checker for the instantiated (resolved) type and maps the branch; only a conditional that stays deferred (its check type is still a type parameter) is refused, with a detail naming the check type and the declaration it sits in.

## Why

The seventh construct gap, 20 declarations, and a checker type shape (ADR-EL-001 §Decision). The census shows it only in zod, the corpus's one checked TypeScript library with types of its own. Every row is a generic type alias whose body is conditional on its own type parameter (`allKeys<T> = T extends any ? keyof T : never`, `deoptional<T>`, `AssertArray<T>`, `typecast<A, T>`, `MakeReadonly<T>`): it is deferred only because it is uninstantiated, which is why this task waits on T-P6-13.

Census rows (first example per library, `census.json` → `gaps[].examples`):

- `zod@ca42965` `t:src/ZodError.ts#allKeys`: This conditional type does not resolve to a supported shape: unresolved conditional type

## Read first

- [the generality census report](../../../../.reports/tsl/census/generality/report.md) and `census.json` (T-P6-02), the group's rows
- [T-P6-13](T-P6-13-generic-type-declarations.md) (instantiation, `typeBindings`)
- `packages/front/src/types.ts` (the `conditional` fact and the TSL-E105 site; how the checker adapter resolves an instantiated type)
- [ADR-EL-001](../../../../spec/decisions/001-grow-by-constructs-not-idioms.md): the fix is the construct, for every program; no library-shaped recognizer (the `check-front-hygiene` idiom-name ban applies)

## Deliverables

- resolution of conditional types at concrete instantiations through the checker adapter
- a located refusal for a deferred conditional, naming its check type
- tests

## Instructions

1. First re-run the census on `main` after T-P6-13 and record this group's remaining rows; that is the scope. If the group is empty, the task closes with that evidence and the regression tests of step 3.
2. Map a conditional type through the checker's resolved type at the instantiation; distributive conditionals over a union resolve member by member, as the checker does. Never evaluate a conditional in the front end.
3. Tests: a conditional over a concrete type maps to its branch; a distributive conditional over a union maps member-wise; a conditional deferred on a type parameter refuses with TSL-E105 naming the parameter.
4. `infer` in the extends clause resolves through the checker too; when the checker leaves it deferred, refuse.

## Acceptance criteria

- [ ] tests: the three cases of Instruction 3 — `pnpm vitest run packages/front/test/<the conditional-type test>` → exit 0
- [ ] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the group's declaration count before and after, per library, and every other group that moved
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- A conditional that resolves to `never` still maps to `never` (TSL-E116 today): do not hide it.
- Depth: resolving a recursive conditional (`recursiveZodFormattedError<T>`) must stay under the existing depth bound and refuse beyond it.

## Out of scope

- Mapped and indexed-access types (the census's lower-ranked TSL-E106 and TSL-E116 groups)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/conditional-types.test.ts`, `packages/front/test/fixtures/conditional-types/**`, `packages/front/test/types.test.ts`

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (re-filed, D-19)
- Re-filed by [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (owner-delegated panel, 2026-12-15: file-granular touches and shared hubs): `touches` set to the file-granular list of PROTOCOL §5.1. Reason (judge): Drops the shared `types.test.ts`: new rows go in `conditional-types.test.ts`, and a row that moves becomes a §6.3 amendment. This also avoids T-P0-46's branch-held `types.test.ts`. It can be the second shared holder of the `types.ts` hub beside T-P0-46.

### 2026-12-15T21:56Z · wf85-impl-T-P6-15 · claimed (plan amendment, PROTOCOL §6.3)
- touches += `packages/front/src/lower/module.ts` (a generic function instance's conditional parameter and result types resolve through the checker's resolved signature at the instance's call sites: the only place the checker instantiates them; census row tempo `guessPattern__ref(…)`), `packages/front/src/tsapi.ts` (adapter read of a conditional's check type, to name it in the TSL-E105 refusal), `packages/front/test/lower-panic.test.ts` (the panic sweep's source scan: the new contained reads are listed or reached), `fixtures/README.md` (append-only provenance row for `packages/front/test/fixtures/conditional-types/**`). No active task holds any of them (checked under the lock).

