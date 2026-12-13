---
id: T-P6-42
title: "A type predicate that narrows a union to an intersection (`u is Extract<U, …> & Extra`) emits a field projection on the union value, which Lean rejects: refuse it, or emit a sound read"
phase: P6
lane: translate
status: in-progress
owner: wf54-impl-T-P6-42
claimed_at: "2026-12-13T11:29:48Z"
size: M
priority: normal
depends_on: [T-P6-41]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/front/test/fixtures/predicate-intersection-narrowing/**"
  - "packages/translate/test/predicate-intersection-narrowing.test.ts"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: null
---

# T-P6-42 — a type predicate narrowing a union to an intersection

> **Found by:** T-P6-41's implementer (wf37-impl-T-P6-41, 2026-12-03), filed at the request of T-P6-41's reviewer
> (wf37-rev-T-P6-41, PROTOCOL §6 step 5). Pre-existing on `main` (be9bc410), outside T-P6-41's path: the narrowed type
> is a merged record (an intersection), not a variant record, so `variantNarrowing` never sees it.

## Goal

A value of a discriminated union narrowed by a user type predicate to an intersection of one of its members with an
extra record (`u is Extract<U, { _tag: "Ok" }> & Extra`) never reaches Lean as a projection on the union value. Either
the declaration is refused with a named TSL-E5xx detail (the Lean union value holds no field of `Extra`), or, where the
read is a field of the member itself, it is emitted through the union's `tsAs_<tag>`; the module elaborates either way.

## Why

Probe (scratch fixture on T-P6-41's branch tree and on `main`'s `expr.ts`, both the same):

```ts
export type OutAlt = { _tag: "Ok"; data: number } | { _tag: "Bad"; code: number }
export type Extra = { extra: number }
export function isRich(u: OutAlt): u is Extract<OutAlt, { _tag: "Ok" }> & Extra { return u._tag === "Ok" }
export function rich(u: OutAlt): number { return isRich(u) ? u.extra + u.data : 0 }
```

All three functions are extracted. The narrowed `u` is typed at a merged record `Merged_tagDataExtra` (canonical shape
`Shape_tag_data_extra_…`); the translator emits `TsLean.JsNum.add u.extra u.data` on `u : Union_OutAlt`, and Lean
rejects the module: `Invalid field 'extra' … Union_OutAlt.extra` and `Invalid field 'data' … Union_OutAlt.data`. The
declaration is emitted, not refused, so every function of the module is lost when its Lean is compiled (corpus build
or a DRT oracle build), the same crash class T-P6-41 removed for shared variant members. Note that the predicate is a
claim the checker trusts: at run time the value may lack `extra`, and the Lean `Union_OutAlt` value has no such field
at all, so a read of `extra` has no sound emission today.

## Read first
- `packages/translate/src/expr.ts` `narrow`, `variantNarrowing` (T-P6-41), and the field-read path that projects on
  the receiver's Lean type
- `packages/front/src/types.ts` how an intersection narrowing is typed (the `Merged_*` record)
- `packages/translate/test/variant-shape-collision.test.ts` (the real-Lean `#guard` probe pattern and its refusal test)

## Instructions
1. Find where a field read on a value whose DECLARED type is a union is emitted when the use type is a record that is
   no variant of that union (here a merged record). Decide: refuse (TSL-E500 with a detail naming the union and the
   predicate's narrowed type) for any field not held by the member, and, if principled under D-02 (a narrowing converts
   nothing), read fields of the member itself through `tsAs_<tag>`. Record why.
2. Fixture `packages/front/test/fixtures/predicate-intersection-narrowing/` (with a `fixtures/README.md` provenance row
   if the convention requires it; amend `touches` per §6.3): the probe above, a read of a member field only
   (`isRich(u) ? u.data : 0`), a string- and a boolean-tagged union, and a control function on the same union that is
   emitted unchanged.
3. Test through the real Lean compiler: the module elaborates; the refused declarations carry the named detail; the
   emitted ones agree with Node as `#guard` rows.

## Acceptance criteria
- [ ] The fixture's module elaborates in real Lean, refused declarations carry their code and detail, every emitted
      function's Node rows hold as `#guard`s — `npx vitest run packages/translate/test/predicate-intersection-narrowing.test.ts` → exit 0
- [ ] Mutation: removing the new refusal/narrowing makes that test fail with the Lean `Invalid field` error — recorded in the handoff
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- D-02 Decision 8c: one conversion point (`emitExpr`); `conversion-point-guard.test.ts` rejects a conversion added at
  a narrowing (T-P6-41's first attempt).
- New spawning tests must be classified in `SPAWNING_TESTS` (`tests/vitest-projects.test.ts` rule (d)).

## Out of scope
- Shared variant members (T-P6-41). Schema structs in two `Schema.Union`s and `Extract<P,…> | Extract<Q,…>` (noted,
  not probed, by T-P6-41).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
