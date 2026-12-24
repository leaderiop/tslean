---
id: T-P6-111
title: "The reference run of a constant answers false for `typeof x` read as a value, and refuses a nil member of a tuple of `unknown`"
phase: P6
lane: translate
status: review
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
- [x] `npx vitest run packages/translate/test/typeof-value-in-constants.test.ts` → exit 0: the constants above, Node against the real Lean compiler
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Any other row of the reference run.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T19:30Z · wf146-impl-T-P6-111 · in-progress → review
- Did: `model-run.ts`: `typeof x` with no literal to compare is the tag; a `let` asks the emission's own `declaredIndexKeepsOption` whether it keeps an option (so a tuple member keeps none); `indexRead` reads a tuple member as a place declared at the member's type (`narrowed`), so `unknown` is the carrier and an option keeps its narrowing. New test and fixture (constants judged by Node and by real Lean, in both directions); one `SPAWNING_TESTS` entry. The rules sit in `ev`/`stmt`/`indexRead`, not in the `REFERENCE` table: neither construct is a library form.
- Acceptance:
  - `npx vitest run packages/translate/test/typeof-value-in-constants.test.ts` → exit 0, 5 passed. Red on the base `model-run.ts`: 4 of 5 fail (`BROKEN` emitted; `NEEDLESS`, `TUPLE_NUL`, `DIRECT_UND` and others refused TSL-E502)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `npx vitest run packages/translate` → not run (§9.2 item 1: the reviewer's pre-merge gate)
  - `pnpm check` → deferred to the sentinel (§9.2)
  - With the neighbours (unknown-elements-in-constants, constant-initialiser-16/-17, present-index-optional-binding, constant-calls-function, tests/vitest-projects) → exit 0, 121 passed
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-translate-imports.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-111`, `node --experimental-strip-types scripts/gen-loop-examples.mjs --check`, `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → exit 0 each
- Tree: a54ed40888b4ea9c76f679aa7879f88f74a8bc4d (before this entry); base 5417368af57a743d84d1bdc65ba8126234f87fba
- Baseline-only: no full run made
- Probes: mutants, each run on the task's test file: tag dropped (`tag === e.value`) → 3 tests fail; always the tag → 4; old `keeps` rule → 3; tuple branch inverted → 4; `member !== undefined` inverted → 4; member returned without `narrowed` → 2. Survivor: `member !== undefined` removed. It is reached only by an index outside the tuple, which `emitTupleRead` refuses (TSL-E500) before the constant is run. An alias `resolve` of the member that no test could kill was removed.
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: (1) two of my commands started more than intended, and I stopped both by pid, my own processes only: a vitest option swallowed the file argument, so the whole repository suite ran for about 7 minutes outside the heavy queue and without the ci profile (it may have started `CI_EXCLUDED_TESTS` files; no such process was left); and `scripts/run-check.mjs --help`, which has no help, ran the check for up to 7 minutes. Neither is used as evidence. (2) The tuple acceptance constants are named `TUPLE_NUL` / `DIRECT_UND` in the fixture.
- Open: T-P6-149 filed: `typeof t[0] === "string" ? t[0].length : 0` over `[unknown, string]` emits ill-typed Lean (`expr.ts`, on main before this task). Its run side is covered here by `narrowed.ts`, without Lean.
- Next: reviewer runs the translate suite and merges (§9.2).
