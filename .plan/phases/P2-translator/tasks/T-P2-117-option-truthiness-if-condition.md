---
id: T-P2-117
title: "A truthiness test over an option fails to elaborate as an `if` condition after a `some`-reassignment (Bool not coerced to Prop)"
phase: P2
lane: translate
status: in-progress
owner: wf48-impl-T-P2-117
claimed_at: "2026-12-12T03:21:22Z"
size: S
priority: normal
depends_on: [T-P2-116]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/option-truthiness-if.test.ts"
  - "packages/translate/test/fixtures/option-truthiness-if/**"
  - "packages/translate/test/nullish-binder.test.ts"
  - "packages/translate/test/truthiness.test.ts"
  - "packages/translate/test/mutation-expr-s03.test.ts"
  - "packages/translate/test/mutation-expr-s06.test.ts"
  - "packages/translate/test/mutation-expr-s07.test.ts"
  - "lean/TsLean/Examples/EmittedLoops.lean"
kpis: [TSL-C1]
adrs: []
evidence: []
---

# T-P2-117 — Option truthiness as an `if` condition

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Found by:** T-P0-61 review F2 audit (wf43-impl-T-P0-61, 2026-12-10).

## Goal

Every `if <test> then do … else do …` the translator emits elaborates in Lean whatever statements precede it: a `Bool` test is always a well-typed `if` condition.

## Why

`a || e` whose left operand is an `option` and whose result needs a fallible `getDM` (a value position typed `number`) emits a monadic `let or_2 ← if (match or_l_1 with | some v => (match v with | TsLean.JsNum.int 0 => false | TsLean.JsNum.nan => false | _ => true) | none => false) then do …` (`truthiness`, `packages/translate/src/expr.ts` ~1173, and `conditionalBinding` ~344). When the same mutable was reassigned just before with a `some (TsLean.Logic.nullish …)` value, Lean rejects the module:

```text
error: Application type mismatch: The argument
  match or_l_1 with | some v => … | none => false
has type Bool but is expected to have type Prop
in the application @ite (JsResult ε (List JsNum)) (match or_l_1 with …)
```

The `Bool`-to-`Prop` coercion is not inserted for the `match` term there (the same shape compiles when the preceding reassignment is `if present then some x else none`). The failure is loud (the module does not elaborate), never a wrong value. Repro (no T-P0-61 form; loops tsconfig: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`):

```ts
export const reassignedOr = (x: number, present: boolean): number[] => {
  let q: number | undefined = present ? x : undefined
  q = (q ?? 7) as number | undefined
  const w = q || 5
  return [w]
}
```

Node: `(3, true)` → `[3]`, `(0, true)` → `[5]`, `(3, false)` → `[7]`. The T-P0-61 form `q ??= 7; const w = (q ||= 5)` reaches the same emission (its left operand is the local typed with its declared `option` type), so it fails the same way until this lands.

## Read first
- `packages/translate/src/expr.ts` `truthiness`, `conditionalBinding`, `case "logic"` (`or`/`and` with a fallible side)
- T-P2-116 (the `some v` binder at the same site; this task depends on it to avoid a conflicting edit)
- `packages/translate/test/support/lean-probe.ts`

## Deliverables
- the emitted `if` condition of a `Bool` test is unambiguous to the elaborator (e.g. `if (<test>) = true then`, or a `Bool`-typed ascription `((<test> : Bool))`), at every emission site of `conditionalBinding` and the pure `if … then … else` for a truthiness test
- `packages/translate/test/option-truthiness-if.test.ts`: the repro above and the `??=`/`||=` form, compiled by the real Lean with Node-checked `#guard` rows (present, absent, 0, NaN)

## Acceptance criteria
- [ ] the repro elaborates and its `#guard` rows agree with a fresh Node run — `npx vitest run packages/translate/test/option-truthiness-if.test.ts` → exit 0
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exits 0 (or every corpus change is justified)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- Keep the emitted text of every other construct byte-identical; the corpus is a regenerated artifact (§8).

## Out of scope
- The binder names (T-P2-116).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
