---
id: T-P6-204
title: "An `unknown` value that lands inside an object literal, a tuple literal or a ternary at an `unknown` place is refused"
phase: P6
lane: front
status: in-progress
owner: wf173-impl-T-P6-204
claimed_at: 2026-12-25T12:45Z
size: M
priority: normal
depends_on: [T-P6-202]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/test/unknown-inside-literals.test.ts"
  - "packages/translate/test/fixtures/unknown-inside-literals/**"
  - "packages/translate/test/unknown-element-after-nil-test.test.ts"
  - "packages/translate/test/fixtures/unknown-element-after-nil-test/refused.ts"
  - "fixtures/README.md"
  - "packages/front/test/fixtures/unknown-inspection/refused.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-204 — an `unknown` value inside a literal or a ternary

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by the orchestrator, from the review of T-P6-198 (its handoff log records the limit and filed no task). Loud, never a wrong value.

## Goal
A value of static type `unknown` is passed on unchanged wherever the place it lands at is `unknown`, whether the place is a parameter, a field of an object literal, a member of a tuple or array literal, or an arm of a ternary.

## Why
T-P6-198 made an element of `unknown[]` readable after a nil test when it is passed whole. The same read one level deeper is refused `TSL-E500`, because the literal is recorded at the narrowed type of the read (`{}`), not at `unknown`:

```ts
box({ v: xs[0] })      // function box(b: { readonly v: unknown }): string
pair([xs[0], x])       // function pair(p: readonly [unknown, unknown]): string
show(b ? xs[0] : x)    // function show(v: unknown): string
```

The object literal over a parameter typed `unknown` is refused too (`TSL-E305`).

## Read first
- The lowering of object, tuple and array literals and of ternaries under a contextual type, and `unknownReadType`, in `packages/front/src/lower/expr.ts`; `testedCarrier`, `carrierAt`, `namesCarrier` in `packages/translate/src/expr.ts`
- The handoff logs of T-P6-175, T-P6-198 and T-P6-202

## Instructions
1. Record each form red, over an element, a name and a parameter, with and without a nil test before it. Include nested literals and the arms of a ternary inside a literal.
2. Find the one place that decides the type at which such a value is recorded, and make it the type of the place it lands at. One rule for every form, not a branch for each kind of literal.
3. Keep refused, loud, a value whose landing type is not `unknown`: the narrowed `{}` is not evidence of a kind.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/unknown-inside-literals.test.ts packages/translate/test/unknown-element-after-nil-test.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for `null`, `undefined` and a value of each kind
- [ ] The refused rows of T-P6-100, T-P6-149, T-P6-175 and T-P6-198 stay refused, or each that moves is explained
- [ ] The goldens and corpus checks exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Reading a field of a value typed `unknown`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
