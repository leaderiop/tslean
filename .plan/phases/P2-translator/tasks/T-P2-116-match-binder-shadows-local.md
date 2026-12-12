---
id: T-P2-116
title: "Fixed `v` binder in the emitted `match` arms shadows a mutable source local named `v`"
phase: P2
lane: translate
status: in-progress
owner: wf47-impl-T-P2-116
claimed_at: 2026-12-12T01:50:11Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/test/nullish-binder.test.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
---

# T-P2-116 — Fresh binders in emitted `match` arms

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Found by:** T-P0-61 (wf39-impl-T-P0-61, 2026-12-03).

## Goal

No emitted `match … with | some v => …` arm can capture or shadow a source local: every such binder is a fresh name from the declaration's name supply (`ctx.names.fresh`), as `nullishOf` already does (`present_<n>`).

## Why

`a ?? b` whose right operand is fallible, over a `let` local named `v`, emits (`packages/translate/src/expr.ts` near line 587):

```lean
let mut v := (if gt_1 then (some x) else none)
let nullish_3 ← match v with
  | some v => pure v
  | none => do …
```

Lean rejects the module: `error: mutable variable `v` cannot be shadowed`. Repro (found by T-P0-61 while adding `??=` rows; the source uses no T-P0-61 form):

```ts
export interface Zero { readonly _tag: "Zero" }
function failNum(): number { throw { _tag: "Zero" } as Zero }
export const plainNullish = (x: number): number => {
  let v: number | undefined = x > 0 ? x : undefined
  const r = v ?? failNum()
  v = 2
  return r + v
}
```

Both declarations extract; the emitted Lean fails to elaborate (`Probe.lean:73:13: error: mutable variable `v` cannot be shadowed`). The same fixed `v` binder appears at `expr.ts` ~1198, ~1442, ~1505–1506 and `convert.ts` ~656; each is either the same loud failure or, where the arm's body mentions a source `v`, a silent capture.

## Read first
- `packages/translate/src/expr.ts` `case "logic"` (the `nullish` arm with fallible `r`), `nullishOf` (already fresh), the `match … | some v` sites listed above
- `packages/translate/src/convert.ts` ~656
- `packages/translate/test/support/lean-probe.ts` (real-Lean `#guard` harness)

## Deliverables
- every fixed `some v` binder in emitted Lean replaced by a fresh name from the declaration's name supply
- `packages/translate/test/nullish-binder.test.ts`: the repro above (and one per other site that a source can reach), compiled by the real Lean with a Node-checked `#guard`

## Instructions
1. Write the failing real-Lean test from the repro first.
2. Replace each fixed binder with `ctx.names.fresh(...)` (or the site's scope equivalent); keep emitted text otherwise byte-identical.
3. Regenerate the Lean corpus and confirm it is unchanged unless a corpus function had a local named `v` reaching one of these sites (justify any change).

## Acceptance criteria
- [ ] the repro elaborates and its `#guard` rows agree with a fresh Node run — `npx vitest run packages/translate/test/nullish-binder.test.ts` → exit 0
- [ ] `rg -n '\| some v =>' packages/translate/src` prints nothing
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exits 0 (or the corpus change is justified)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- A binder inside a pure term (`(match t with | some v => … )`) must still be fresh: the arm's body may mention a source `v`.

## Out of scope
- Any other naming change in the emission.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
