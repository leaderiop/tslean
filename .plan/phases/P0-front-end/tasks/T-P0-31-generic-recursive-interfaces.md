---
id: T-P0-31
title: "Generic recursive interfaces (Role<TName>) map by named instantiation instead of refusing"
phase: P0
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P0-29]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/mono.ts"
  - "packages/front/test/**"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
ccr: null
---

# T-P0-31 — Generic recursive interfaces

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-29](T-P0-29-recursive-named-types.md) (finding)

## Goal

`apps/iterative-role-names.ts` declares `export interface Role<TName extends string = string> { name: TName; permissions: ReadonlyArray<Permission>; inherits: ReadonlyArray<Role> }`. The interface is generic (TSL-E122 at the declaration) and recursive: `inherits` is `ReadonlyArray<Role<string>>`. Its three functions (`flattenPermissions`, `flattenAll`, `roleNames`) are refused with TSL-E118. T-P0-29 keeps that refusal but reports it at the first re-entry (`recursive type Role<string> has no non-generic declaration to refer to`) instead of at the depth bound.

## Why

A generic interface is not one record: every instantiation is a different record, so `collectTypeDecls` neither registers nor emits it (registering the name would make `Role<"admin">` resolve to the default-constraint shape, T-P0-28). A recursive generic instantiation therefore has no declaration to refer to. The fix is to make the INSTANTIATION the declaration: register one named declaration per resolved instantiation (`Role<string>` → `t:file#Role<string>`; the id is deterministic), map its body with that id pre-registered so the recursive `Role<string>` field is a `ref`, and let function instances (T-P0-19) refer to it.

## Deliverables

- front: instantiation-keyed declarations for generic interfaces, ids and names deterministic, recursion by `ref`; the mono planner's argument mapping (`mapArg`) shares the table; tests: self-recursive generic instantiated at two distinct arguments (two declarations, no cross-talk), and a generic whose instantiation set does not close (polymorphic recursion: `Wrapper<Wrapper<T>>`) still refused with a registered code.
- the three `iterative-role-names` functions extracted, emitted, `lake build`-green.
- regenerated goldens/corpus; census before/after.

## Acceptance criteria

- [ ] `apps/iterative-role-names.ts#flattenPermissions`, `#flattenAll`, `#roleNames` absent from `refused`
- [ ] `packages/front/test/recursive-types.test.ts`'s `wrapped` case is either extracted or refused with a code that names polymorphic recursion, and the test is updated with the reason
- [ ] `~/.elan/bin/lake build TsLeanCorpus`, `node scripts/check-lean-axioms.mjs TsLeanCorpus`, `pnpm check` exit 0

## Pitfalls

- Never widen the unification walk (T-P1-20 exponential-class bug); do not raise the depth bound.
- An instantiation of a recursive generic at a type that contains the generic again (`Wrapper<Wrapper<number>>`) generates infinitely many declarations: it must refuse, not loop.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
