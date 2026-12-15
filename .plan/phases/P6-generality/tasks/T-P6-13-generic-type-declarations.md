---
id: T-P6-13
title: "Generic type declarations (interfaces, type aliases) map by named instantiation at each use, instead of refusing the declaration"
phase: P6
lane: front
status: claimed
owner: wf77-impl-T-P6-13
claimed_at: 2026-12-15T12:46Z
size: L
priority: normal
depends_on: [T-P6-02, T-P0-31]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/mono.ts"
  - "packages/translate/src/**"
  - "packages/front/test/generic-type-declarations.test.ts"
  - "packages/front/test/fixtures/generic-type-declarations/**"
  - "packages/front/test/types.test.ts"
  - "packages/front/test/lower-module.test.ts"
  - "packages/front/test/mono.test.ts"
  - "packages/front/test/recursive-types.test.ts"
  - "packages/translate/test/generic-type-declarations.test.ts"
  - "packages/translate/test/fixtures/generic-type-declarations/**"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: null
---

# T-P6-13 — Generic type declarations (interfaces, type aliases) map by named instantiation at each use, instead of refusing the declaration

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md), [T-P0-31](../../P0-front-end/tasks/T-P0-31-generic-recursive-interfaces.md)
> **Filed by:** T-P6-02, generality census construct gap **#2** — `TSL-E122` *<name> is generic*: 87 declarations in 1 library (zod 87) (`.reports/tsl/census/generality/report.md`, `census.json` `gaps[]`).

## Goal

A generic `interface` or `type` alias is no longer refused at its declaration (TSL-E122 "monomorphization lands in T-P0-19"): each **use** at concrete type arguments (`ParseReturnType<string>`, `ZodFormattedError<T, string>` after defaults) maps to one named, deterministic instantiation declaration, the way T-P0-19 instantiates generic functions per call-site tuple. A declaration with no concrete use stays out of the output without a refusal of its users; a use that cannot be made concrete keeps a located, registered refusal.

## Why

The second construct gap, 87 declarations, and a checker type shape (ADR-EL-001 §Decision names it as permitted growth). The census shows it only in zod because zod is the corpus's one checked TypeScript library with types of its own (luxon is unchecked JavaScript, compare-versions is 245 lines); the construct is general TypeScript. Of the 89 zod declarations refused with TSL-E122 (the code ranking), 79 are type declarations (`t:` ids) and 10 are values. The message still says "monomorphization lands in T-P0-19", but T-P0-19 (done) instantiates generic functions only; type declarations fall through `lowerTypeOnly` in `packages/front/src/lower/module.ts`, which refuses any declaration with type parameters. T-P0-31 (todo, a dependency) introduces instantiation-keyed declarations for one recursive generic interface; this task makes it the rule for every generic type declaration.

Census rows (first example per library, `census.json` → `gaps[].examples`):

- `zod@ca42965` `t:src/ZodError.ts#ZodFormattedError`: Generic declaration is outside the verified subset: ZodFormattedError is generic — monomorphization lands in T-P0-19 (its type parameter default U = string does not make it instantiable)

## Read first

- [the generality census report](../../../../.reports/tsl/census/generality/report.md) and `census.json` (T-P6-02), the group's rows
- [T-P0-19](../../P0-front-end/tasks/T-P0-19-monomorphization.md) and `packages/front/src/mono.ts` (instance naming: a pure function of the mapped type arguments, never checker ids)
- [T-P0-31](../../P0-front-end/tasks/T-P0-31-generic-recursive-interfaces.md) (instantiation-keyed declarations, recursion by `ref`)
- `packages/front/src/lower/module.ts` (`lowerTypeOnly`, the class TSL-E122 site) and the `typeBindings` of `packages/front/src/types.ts`
- [ADR-EL-001](../../../../spec/decisions/001-grow-by-constructs-not-idioms.md): the fix is the construct, for every program; no library-shaped recognizer (the `check-front-hygiene` idiom-name ban applies)

## Deliverables

- instantiation of generic interfaces and type aliases at concrete uses (type references in parameters, results, fields, other instantiations), with deterministic ids and names
- the translator emits each instantiation as an ordinary declaration
- tests (positive and negative) and a DRT row

## Instructions

1. Register one declaration per distinct concrete instantiation reached from an extracted or extractable declaration; its id extends the generic's id with the canonical encoding of the type arguments (T-P0-05 naming rules), after applying defaults.
2. Map the body with the type parameters bound (`typeBindings`), so a `T` inside the body maps to the argument, never to TSL-E111.
3. A generic declaration itself produces no outcome row of status `refused` when every use is instantiated; a use whose arguments are not concrete (a type parameter of an uninstantiated generic, polymorphic recursion, more than the instance cap) refuses at the use with a registered code naming why.
4. Keep the instance cap and the polymorphic-recursion refusal of T-P0-19/T-P0-31; never widen the unification walk.
5. Re-measure: TSL-E105 (T-P6-15) and TSL-E111 (T-P6-16) groups shrink where a conditional type or a type parameter sat inside a now-instantiated body; list both groups' before/after counts in the handoff.

## Acceptance criteria

- [ ] tests: a generic interface and a generic type alias used at two distinct argument tuples give two declarations with no cross-talk; a default type argument is applied; a use at a type parameter of an uninstantiated generic refuses at the use — `pnpm vitest run packages/front/test/<the generic-type test>` → exit 0
- [ ] DRT agreement with Node on a function whose parameter is a generic record instantiated at `string` and at `number`
- [ ] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the group's declaration count before and after, per library, and every other group that moved
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- Registering the bare generic name would make every use resolve to the default-constraint shape (the T-P0-28 silent-field bug): register instantiations only.
- `Wrapper<Wrapper<T>>` style instantiation sets do not close: refuse, never loop.
- Generic classes (`class ZodType<…>`, one declaration of this group) depend on T-P6-05/T-P6-06/T-P6-09; leave them refused with the class code.

## Out of scope

- Conditional, mapped and indexed-access types inside a body that stay unresolved after instantiation (T-P6-15 and the census's lower-ranked groups)
- Higher-rank generics

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/generic-type-declarations.test.ts`, `packages/front/test/fixtures/generic-type-declarations/**`, `packages/front/test/types.test.ts`, `packages/front/test/lower-module.test.ts`, `packages/front/test/mono.test.ts`, `packages/front/test/recursive-types.test.ts`; `packages/translate/test/**` → `packages/translate/test/generic-type-declarations.test.ts`, `packages/translate/test/fixtures/generic-type-declarations/**`

### 2026-12-14T18:52Z · wf54-impl-T-P6-13 · claimed → todo (claim released, PROTOCOL §3 rule 4)
- Released without work: not eligible while T-P6-07 is active. T-P6-07 (status claimed, owner wf54-impl-T-P6-07, branch `tsl/T-P6-07-regex-literal` mid-review) lists `packages/front/src/types.ts` (added by its 2026-12-13 §6.3 amendment) and `packages/translate/src/**`, both in this task's touches; `check-plan` reports the overlap as a warning at claim time.
- The overlap is not avoidable by narrowing touches: generic interfaces are expanded inline at each use by the type mapper (`packages/front/src/types.ts`, gather pass "A generic interface is not one record", `genericInterfaceInstance`/`genericInstanceId` of T-P0-31), so registering named instantiations (Instructions 1–3) changes `types.ts`, besides the `lowerTypeOnly` TSL-E122 site in `lower/module.ts`.
- Re-claimable once T-P6-07 is done (or its touches no longer list `types.ts`/`packages/translate/src/**`); scheduling should treat T-P6-07 → T-P6-13 as an order.
