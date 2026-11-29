---
id: T-FLOW-23
title: "Lower the angle-bracket type assertion `<T>x` through the same `assumeCast` as `x as T` (spec 016 lists `TypeAssertionExpression` as modelled; `lowerExpr` refuses it TSL-E214)"
phase: FLOW
lane: front
status: in-progress
owner: wf5-impl-T-FLOW-23
claimed_at: "2026-11-29T19:59:54Z"
size: S
priority: normal
depends_on: [T-FLOW-16, T-FLOW-17, T-BLT-24, T-BLT-31, T-CHK-13, T-CHK-25, T-PIPE-07]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/type-assertion-lowering.test.ts"
  - "packages/front/test/fixtures/type-assertion/**"
  - "packages/translate/test/cast-option-unwrap.test.ts"
  - "packages/translate/test/fixtures/cast-option-unwrap/input.ts"
  - "packages/cli/test/cast-assumption-report.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02]
findings: [C01.17]
fulfils: []
relates: [T-FLOW-16, T-FLOW-05]
---

# T-FLOW-23 — Lower `<T>x` like `x as T`

> **Filed 2026-10-08 under PROTOCOL §6.5** from the T-FLOW-16 implementation and review (`[claude-reviewer-T-FLOW-16]`). T-FLOW-16 pins the current outcome in its sweep (`angle`: `<number>xs[i]` is refused `TSL-E214` at the front) and records the gap under Open. It does **not** block T-FLOW-17 (a call on an `Option`-typed callee does not involve a type assertion). Order is by V8 on `packages/front/src/lower/expr.ts`: after T-FLOW-17, which also edits that file.

## Goal
`<number>x` (a `TypeAssertionExpression`) lowers to the same `assumeCast` with a recorded `cast` assumption as `x as number`, so it takes the T-FLOW-16 unwrap over an option and every other outcome of an `as` cast. Either that, or the `TypeAssertionExpression` row of spec 016 is changed to the truth (`refused (TSL-E214)`); the row and the code must not disagree. The default, and the task's deliverable, is the lowering: the construct is the same assertion with a different spelling, and `tsconfig` files without JSX are the only place it parses.

## Why
- `spec/components/016-construct-coverage.md` row `TypeAssertionExpression`: `modelled` — "`assumeCast` (cast assumption recorded)". `packages/front/src/lower/expr.ts` `lowerExpr` (`case SyntaxKind.AsExpression: return lowerAsCast(ctx, node)`, `:108`) has no `TypeAssertionExpression` case, so `<number>xs[i]` falls to the default refusal `TSL-E214`; the only mentions of the kind are the two wrapper-stripping lists (`stripValueWrappers`, `:1289-1290`, and `module-init.ts:182,1121`), which treat it as an erased wrapper. The front's own wrapper list therefore knows it is a cast while the lowering refuses it.
- A refusal is sound (located, loud). Normal priority: an idiom of older TypeScript, not of Effect code.
- `packages/translate/test/cast-option-unwrap.test.ts` (`angle` in `SWEEP`) pins the refusal today; this task rewrites that one row.

## Findings addressed
- **C01.17** (new, `.tasks/FINDINGS.md`): closed in full by the Deliverables.

## Decision
- **D-02 (one conversion point):** `<T>x` is an `assumeCast` like any other; the translator's unwrap is T-FLOW-16's, selected by the (from, to) types. No second site and no translator change.

## Read first
- `packages/front/src/lower/expr.ts` `lowerExpr` (`:100-115`), `lowerAsCast` (`:1670`), `stripValueWrappers` (`:1284`), `lowerNonNull`.
- `packages/front/src/lower/module-init.ts:175-190,1115-1125` (the wrapper lists a new lowering must stay consistent with).
- `spec/components/016-construct-coverage.md` rows `AsExpression`, `TypeAssertionExpression`.
- `packages/translate/test/cast-option-unwrap.test.ts` (`SWEEP`, `angle`) and its fixture.

## Deliverables
1. **`lowerExpr`:** `case SyntaxKind.TypeAssertionExpression` lowers through `lowerAsCast` (the node's `type` child is the target, as for `AsExpression`; one new case, no copy of `lowerAsCast`).
2. **Tests:** `packages/front/test/type-assertion-lowering.test.ts` (+ fixture): `<number>xs[i]`, `<Rule>r` (`r: Rule | undefined`), `<number[]>xs`, `<const>[1, 2]` (the `const` form is `as const`'s: record the outcome), each lowered to an `assumeCast` with a `cast` assumption and the same TSIR as the `as` spelling (compare the two spellings structurally).
3. **`cast-option-unwrap.test.ts`:** the `angle` row moves from `extraction: "TSL-E214"` to `extracted`/`emitted` and joins `CONVERTING`; one Node-vs-Lean row pair (defined value, violated cast), like `okAt`.

## Interface
```ts
// packages/front/src/lower/expr.ts
// lowerExpr: SyntaxKind.TypeAssertionExpression -> lowerAsCast(ctx, node)   // an assumeCast with a recorded "cast" assumption
```

## Instructions
1. After T-FLOW-16 and T-FLOW-17 are `done`: rebase; reproduce `angle` refused TSL-E214 (record it).
2. Write `type-assertion-lowering.test.ts` first; the `<T>x` rows must fail (refused) before the change.
3. Add the case; run the new test, `cast-option-unwrap.test.ts`, `pnpm exec vitest run packages/front`.
4. `gen-tsir-goldens --check` and `gen-corpus-lean --check` (expected unchanged unless a corpus function uses `<T>x`: list any); the census `cmp` (the diff touches `packages/front`); DRT `pr`; `pnpm check` once.

## Tests replaced (deleted / moved)
- **New at the interface:** `type-assertion-lowering.test.ts`.
- **Deleted:** none. The `angle` sweep row is rewritten to the converting outcome (listed in the handoff).
- **Kept unchanged (regression guards):** every other `SWEEP` row; the `as` rows.

## Acceptance criteria
- [ ] `<number>xs[i]` extracts and translates and agrees with Node for a defined value; Lean fails as a model failure where Node returns `undefined` (the documented class "assumed cast violated") — `pnpm exec vitest run packages/translate/test/cast-option-unwrap.test.ts`.
- [ ] Mutation proof, KILLED/SURVIVED: the new case removed (E214 again) -> KILLED; the case lowered to `lowerNonNull` (a `nonNull` id instead of `cast`) -> KILLED by the assumption-kind assertion; the `<const>` form lowered as a plain cast -> KILLED.
- [ ] The report lists the cast ASSUMED (same assertion as `cast-assumption-report.test.ts`).
- [ ] Census `cmp` of `qadi.json` against a clean `main` worktree (the diff touches `packages/front`); TSIR goldens and corpus byte-identical or each change justified; DRT `pr` 0 divergences.
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **`<T>x` in a `.tsx` file** is JSX, not an assertion; the checker never produces the kind there, so no handling is needed.
- **A second wrapper list.** `stripValueWrappers` and `module-init.ts` already treat the kind as a wrapper; do not add a third list. Keep their behaviour.
- **The `<const>` form.** `<const>[1, 2]` is the angle spelling of `as const`; lowering it as an ordinary cast would record a cast assumption `as const` does not have. Record whichever `as const` does.

## Out of scope
- The translator and the unwrap (T-FLOW-16).
- A type assertion's JSX ambiguity.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
