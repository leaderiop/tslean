---
id: T-P6-191
title: "A present value a false predicate claims is a nil is tested as that nil, not by its value"
phase: P6
lane: translate
status: claimed
owner: wf165-impl-T-P6-191
claimed_at: 2026-12-25T06:00Z
size: S
priority: critical-path
depends_on: [T-P6-179, T-P6-180]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/tested-claimed-nil.test.ts"
  - "packages/translate/test/narrowed-to-nil.test.ts"
  - "packages/translate/test/fixtures/tested-claimed-nil/**"
  - "packages/translate/test/claimed-nil-constant.test.ts"
  - "packages/translate/test/fixtures/claimed-nil-constant/**"
  - "packages/translate/test/mutation-expr-s06.test.ts"
  - "packages/translate/test/mutation-expr-s07.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-191 — a test of a value claimed a nil reads the value

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf164-impl-T-P6-180`.

## Goal
A test of a value a written type predicate claims is a nil gives Node's answer, or fails the model. It never gives the answer of the claimed nil.

## Why
A silent wrong value in a function, measured on T-P6-180's branch in the real compiler (the `wrong…` constants of `claimed-nil-constant`, elaborated without the reference run):

```ts
const isNull = (x: string | null): x is null => x !== ""
function heldTest(x: string | null): number { if (isNull(x)) { return x ? 1 : 2 } return 0 }                   // f("q"): Node 1, Lean 2
function heldIs(x: string | null): boolean { return isNull(x) ? x === null : false }                           // f("q"): Node false, Lean true
function heldTypeof(x: string | null): boolean { return isNull(x) ? typeof x === "string" : false }            // f("q"): Node true, Lean false
function kindOf(x: string | null): string { return isNull(x) ? typeof x : "none" }                             // f("q"): Node "string"
function sameOption(x: string | null, y: string | null): boolean { return isNull(x) ? x === y : false }        // f("q", "q"): Node true, Lean false
```

The emission reads such an operand where it is held (`{ held: true }`), so `narrowedNil` does not check it, and answers from the type claimed. T-P6-180 refuses a constant that meets one (`TSL-E502`); a function still gives the wrong value.

## Read first
- `narrowedNil`, `nilOperandKind`, `conditionOf` and the `eq`, `not` and `typeTest` forms in `packages/translate/src/expr.ts`; `Run.claimsNil` in `packages/translate/src/model-run.ts`; T-P6-133, T-P6-179, T-P6-180

## Instructions
1. Record the failure red: `x ? …`, `!x`, `x === null`, `x === y`, `typeof x` and an operand of a tested `||`, of a local, a field and a tuple member.
   Include the cases of T-P6-189, dropped as a duplicate of this task: a union (`type Text = string | number | boolean`) claimed `null` where it is `Text | null` or `Text | null | undefined`, `!==` with either nil, `&&`, and an array element. The `typeof` cases above are closed by T-P6-179: keep them as rows. The text test of `packages/translate/test/narrowed-to-nil.test.ts` (function `tested`) pins that such a comparison is not checked.
2. Test the value the place holds, or check the claim as `narrowedNil` does. Make `Run.claimsNil` follow the choice: where the emission gives Node's answer, the constant is emitted again.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/tested-claimed-nil.test.ts packages/translate/test/claimed-nil-constant.test.ts` → exit 0, every row run in Node and in the real Lean compiler
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the new branches are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- `typeof` of an option claimed one kind (T-P6-179).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
