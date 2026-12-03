---
id: T-P6-41
title: "A narrowed member of a union whose shape equals a variant of an EARLIER union reads as that union's variant: the emitted Lean projects a field of the union itself and does not compile"
phase: P6
lane: front
status: in-progress
owner: wf37-impl-T-P6-41
claimed_at: 2026-12-03T08:56:23Z
size: M
priority: normal
depends_on: [T-P6-14]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/convert.ts"
  - "packages/front/test/fixtures/variant-shape-collision/**"
  - "packages/front/test/variant-shape-collision.test.ts"
  - "packages/translate/test/variant-shape-collision.test.ts"
  - "packages/cli/test/drt-variant-shape-collision.test.ts"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: null
---

# T-P6-41 — a narrowed union member that collides with an earlier union's variant shape

> **Found by:** T-P6-14's implementer (wf36-impl-T-P6-14, 2026-12-02), while pinning the boolean arm of the tag
> comparisons. Pre-existing for string tags; T-P6-14's boolean tags (`{ success: true; data: T }`, every zod result)
> make it common.

## Goal

When two unions share a member of the same shape, a value of the SECOND union narrowed to that member is a variant of
the second union, and its fields are read through that union's `tsAs_*`. The emitted Lean compiles and agrees with Node.

## Why

`variantRecordOf` (`packages/front/src/types.ts`) maps an anonymous member type to the variant record of the FIRST
union in declaration order whose variant has the same fields (T-CHK-45 rank). The narrowed type of `a` in
`a._tag === "Ok" ? a.data : …` for `type OutAlt = { _tag: "Ok"; data: number } | { _tag: "Bad"; code: number }`, declared
after `type Outcome = { _tag: "Ok"; data: number } | { _tag: "Err"; error: string }`, therefore maps to `OutcomeOk`, a
variant of `Outcome`. The translator's `narrow` (`packages/translate/src/expr.ts`) finds the variant's union differs from
the declared `OutAlt` and emits `pure a.data` on the `Union_OutAlt` value: Lean rejects it (`Invalid field data … of
type Union_OutAlt`). Reproduced on T-P6-14's branch tree (string tags, code path unchanged from `main`) and with
`success: true | false` (`type SafeAlt = { success: true; data: number } | { success: false; code: number }` after
`SafeParse`). The declaration is emitted, not refused, so the failure surfaces only when its Lean is compiled (the
corpus build or a DRT oracle build of the module fails), a crash rather than a silent wrong value, but every function
of the module is lost with it.

## Read first
- `packages/front/src/types.ts` `variantRecordOf`, `namedUnionOf`, `variantRecordIdentity`
- `packages/translate/src/expr.ts` `narrow`; `packages/translate/src/unions.ts` `variantOf`
- T-P6-14's fixture comment at `SafeAlt` (`packages/front/test/fixtures/literal-tag-unions/input.ts`)

## Instructions
1. Decide where the narrowed member's identity comes from: the checker knows which union's member the narrowed type is
   (the member type object of the declared union); prefer the union of the declared type of the narrowed expression over
   the first structural claimant, or have `narrow`/`variantOf` accept a variant record shared by the declared union.
   Choose the principled fix and record why.
2. Fixture: the string pair (`Outcome`/`OutAlt`) and the boolean pair (`SafeParse`/`SafeAlt` with the same `true`
   member), each with a narrowing read and a widening between the two unions; Node `#guard` rows through the real Lean
   compiler and a DRT run.

## Acceptance criteria
- [ ] The fixture's functions are extracted, emitted, and every Node row holds as a `#guard` in real Lean — `npx vitest run packages/translate/test/variant-shape-collision.test.ts` → exit 0
- [ ] Mutation: reverting the fix makes that test fail (the Lean `Invalid field` error) — recorded in the handoff
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Changing the T-CHK-45 rank rule for records that are not union members.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
