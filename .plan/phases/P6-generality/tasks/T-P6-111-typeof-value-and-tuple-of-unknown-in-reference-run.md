---
id: T-P6-111
title: "The reference run of a constant answers false for `typeof x` read as a value, and refuses a nil member of a tuple of `unknown`"
phase: P6
lane: translate
status: in-progress
owner: wf146-impl-T-P6-111
claimed_at: 2026-12-24T19:05Z
size: S
priority: normal
depends_on: [T-P6-107, T-TRK-53]
human_gate: null
touches:
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/typeof-value-in-constants.test.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "packages/translate/test/fixtures/typeof-value-in-constants/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-111 — The reference run of a constant answers false for `typeof x` read as a value, and refuses a nil member of a tuple of `unknown`

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by wf137-impl-T-P6-107.

> **Amended 2026-12-24 by the orchestrator:** depends on T-TRK-53, which replaces the `switch (form)` of the reference run (`model-run.ts:1219`) by a total `REFERENCE` table keyed by `FormId`; this task's two rows are added to that table, not to the `switch` (both edit `model-run.ts`; the panel orders the gap task first, `.tasks/reports/AR2-filing-plan.md`).

## Goal
The reference run of a module constant (`model-run.ts`) computes the string of `typeof x` where it is a value, and reads a member of a tuple of `unknown` values as the carrier.

## Why
Measured on the branch of T-P6-107 (its base has the same rows), through the real Lean compiler:

```ts
function ty(x: unknown, n: number): number { const t = typeof x; return t === "string" ? n / 0 : 1 }
export const BROKEN = ty("a", 1)
function ty2(x: unknown, n: number): number { const t = typeof x; return t === "string" ? 1 : n / 0 }
export const NEEDLESS = ty2("a", 1)
function tup(t: [unknown, string]): boolean { const x = t[0]; return x === null }
export const TUPLE = tup([null, "a"])
```

- `BROKEN` is emitted and Lean rejects its `rfl`, so the whole module does not build (the failure T-OUT-17 removed). `NEEDLESS` is refused TSL-E502, though Lean completes it. The front lowers `typeof x` as a value to a `typeTest` of op `typeof` whose `value` is `null`; the run compares the tag with that `null` and answers `false`.
- `TUPLE` is refused TSL-E502 ("an absent value narrowed to its value type"), and so is `t[0] === undefined` over `[undefined, "a"]`. Lean completes both.

All are loud, never a wrong value.

## Read first
- the `typeTest` case of `ev`, `stmt` (case `let`) and `indexRead` in `packages/translate/src/model-run.ts`; `declaredIndexKeepsOption` in `packages/translate/src/convert.ts`; T-OUT-17, T-P6-107

## Instructions
1. Record the three constants red.
2. A tuple member always exists, so its read keeps no option, as `declaredIndexKeepsOption` says; a member that is an option keeps its narrowing.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/typeof-value-in-constants.test.ts` → exit 0: the constants above, Node against the real Lean compiler
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Any other row of the reference run.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
