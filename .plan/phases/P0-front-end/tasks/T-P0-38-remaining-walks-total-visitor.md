---
id: T-P0-38
title: "Move the remaining TSIR walks onto the total visitor (ownership params/exact, module effect summary): they skip `{name,value}` field records and condition positions"
phase: P0
lane: front
status: claimed
owner: omp-front-38
claimed_at: 2026-09-29T13:36Z
size: M
priority: critical-path
depends_on: [T-P0-33]
human_gate: null
touches:
  - "packages/front/src/ownership/params.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/ownership/local.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/ownership-local.test.ts"
  - "packages/front/test/tsir-walk.test.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P0-38 — Move the remaining TSIR walks onto the total visitor

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Depends on:** T-P0-33 · **Blocks:** T-P3-08 (must not wire the ownership passes over these walks)

## Goal

Every analysis over a lowered body walks it with `walkStmts`/`walkExpr` (`packages/front/src/tsir-walk.ts`, T-P0-33), so no expression position (an object-literal field value, an `if`/loop condition, a `for...of` iterable, a `switch` discriminant) is invisible to it.

## Why (probed 2026-09-29 by the T-P0-33 reviewer)

T-P0-33 replaced the hand-rolled walks of `throws.ts` and `effects.ts`. Four more use the same defective idiom, `"k" in item` (skips every untagged `ExprField` record `{ name, value }`: object-literal fields, spreadUpdate fields, spreadMerge `props`) and/or visit only `expr`/`return`/`let`/`assign`/`throw` statements (never `if.cond`, `loop.cond`, `switch.scrutinee`, `forOf.iterable`):

- `ownership/exact.ts` (R-Exact, TSL-E305), `ownership/params.ts` (R-UniqueParam call sites, TSL-E301/E307), `ownership/local.ts`;
- `lower/module.ts` `effectSummary` (`libEffects`, `mutatesCaptures`): `translate/src/funs.ts:170` decides "pure function" from `effects.libEffects.length === 0`.

Probe (`analyzeExactness` over the extracted program, scratch fixture, deleted). All four take `x: Rec` (a non-exact parameter) and call `Object.keys(x)`:

```ts
export const plain = (x: Rec) => Object.keys(x)                                    // TSL-E305 reported
export const inField = (x: Rec) => ({ ks: Object.keys(x) })                        // NOT reported
export const inIf = (x: Rec): number => { if (Object.keys(x).length > 0) return 1; return 0 }   // NOT reported
export const inWhileCond = (x: Rec): number => { let n = 0; while (Object.keys(x).length > n) { n = n + 1 } return n }  // NOT reported
```

Not a silent wrong meaning in the shipped pipeline today only because these passes are not wired into extraction yet (`grep analyzeExactness packages/*/src` finds no caller; even `plain` is extracted): the moment T-P3-08 wires them, every miss above becomes a silently accepted ownership violation. Same for a call to a mutating same-module function in an `if` condition or object field (R-UniqueParam call-site collection misses it).

## Deliverables

- the four walks rewritten over `tsir-walk.ts` (no `"k" in` left: `grep -rn '"k" in' packages/*/src` is empty); a test per position (field value, `if`/`while`/`for` condition, iterable, discriminant, lambda body) per analysis, failing on the old walk;
- `lower/module.ts` `effectSummary`: `libEffects` and `mutatesCaptures` complete; census of `libEffects` changes across the corpus goldens (regenerate; list every declaration whose summary or emitted purity changes, and any merged proof affected);
- extend `tsir-walk.test.ts` if a helper (e.g. `collectExprs`) is added.

## Acceptance criteria

- [ ] the four probes above each report TSL-E305 (front-end test, fails before)
- [ ] `grep -rn '"k" in' packages/*/src` → no output
- [ ] census recorded; `lake build TsLeanCorpus TsLeanProofs`, `node scripts/check-lean-axioms.mjs TsLeanProofs`, `pnpm check` exit 0

## Out of scope

- Wiring the ownership passes into extraction (T-P3-08).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · omp-reviewer · created (finding of the T-P0-33 review)
- Evidence: probes above; `packages/front/src/ownership/{params,exact}.ts`, `packages/front/src/lower/module.ts:944`.
