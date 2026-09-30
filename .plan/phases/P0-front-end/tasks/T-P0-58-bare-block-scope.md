---
id: T-P0-58
title: "A bare block `{ … }` is spliced into its parent: a `let` that shadows an outer local outlives the block (the TSIR and the emitted Lean return the inner value)"
phase: P0
lane: front
status: claimed
owner: omp-front-58
claimed_at: 2026-09-30T13:00Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/tsir-scope.ts"
  - "packages/front/test/lower-stmt.test.ts"
  - "packages/front/test/tsir-scope.test.ts"
  - "packages/front/test/shadowing.test.ts"
  - "packages/front/test/fixtures/shadowing/**"
  - "packages/translate/src/**"
  - "packages/translate/test/**"
  - "packages/smt/src/encode.ts"
  - "packages/smt/test/**"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: CCR-EL-163
---

# T-P0-58 — A bare block is spliced into its parent: a shadowing `let` outlives the block

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** critical-path
> **Found by:** the T-PS-10/12/11 review (omp-reviewer, 2026-09-30), while probing the SMT encoder's block scoping.

## Goal

A block statement nested in a statement list keeps its scope in TSIR: after the block, every local it declared is out of scope and an outer local it shadowed is visible again, in the TSIR, in the emitted Lean and in the SMT encoding.

## Why

`lowerStatement` (`packages/front/src/lower/stmt.ts`, `case SyntaxKind.Block: return lowerBlock(ctx, node)`) returns the block's statements to be spliced into the enclosing list, and a TSIR local id is the source name (`l:x`, EL-COMP-005 §5.1). So

```ts
export function bare(a: number): number {
  let x = 5
  { let x = 1; x = x + a }
  return x
}
```

lowers to `let l:x = 5; let l:x = 1; l:x := l:x + l:a; return l:x`, and `main` (6a3e321) emits

```lean
let mut x := (TsLean.JsNum.int 5)
let mut x := (TsLean.JsNum.int 1)
let add_1 ← TsLean.JsNum.add x a
x := add_1
return x
```

Node: `bare(2) === 5`; the emitted Lean returns `3`. This is a miscompilation (wrong value, not a refusal). Without shadowing, splicing is harmless, which is why no corpus function shows it. `if`/loop/switch bodies are nested TSIR blocks and are not affected (the SMT encoder restores shadowed bindings at those block exits since the T-PS-10 review).

## Instructions

1. Either lower a bare block that declares a `let`/`const` to a scoped TSIR form (for example an `if (true) { … } else {}` with a note, or a new statement kind if EL-COMP-005 allows one), or refuse it with a located code when one of its declarations shadows an in-scope local; a block that declares nothing may keep splicing. Decide with the translator and the SMT encoder in mind (both already handle `if` blocks) and record the decision.
2. Coordinate with T-P0-56 (shadowed bindings share one `LocalId`): if that task gives shadowing bindings distinct ids, this defect disappears with it; say so in both handoffs.
3. Regenerate goldens and corpus with the generators; list the changed declarations.

## Acceptance criteria

- [ ] `bare` above: extracted TSIR keeps the scope (or is refused with a located code); if emitted, the Lean returns `5` for `a = 2` (Node-checked test)
- [ ] a bare block without declarations still extracts as before (no golden change for it)
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · omp-reviewer · created
- Repro: `extractProgram` on the file above, then `translateProgram` (packages/translate/src/emit.ts) on `main` 6a3e321: the Lean shown. `node -e 'function bare(a){let x=5;{let x=1;x=x+a}return x}; console.log(bare(2))'` → 5.

### 2026-09-30 · omp-reviewer · still open after T-P0-54 (not fixed, not superseded)
- Checked at the T-P0-54 merge (rebased branch = `main` 36b138b + T-P0-54): T-P0-54 scopes the lowering's SYMBOL table per block (`withLocalScope`), but `lowerStatement` still returns a bare block's statements for splicing and ids stay per name, so the TSIR is unchanged; its new well-scopedness check (`packages/front/src/tsir-scope.ts`) accepts a second `let l:x` in the same list (it only checks that references are bound). T-P0-56 (distinct ids for shadowing bindings) would remove it; T-P0-54 does not.
- Current emission (T-P2-32 translator): the `let` shadow in the repro above now FAILS to elaborate (`mutable variable x cannot be shadowed` — loud), but the `const` shadow is **silent**:
  ```ts
  export function bareConst(a: number): number {
    const x = 5
    { const x = a * 2; if (x > 100) return x }
    return x
  }
  ```
  TSIR `let l:x = 5; let l:x = a * 2; if … return l:x; return l:x`, Lean `let x := 5; let x ← mul a 2 …; return x` → `bareConst(3)` = **6** in Lean, **5** in Node (`#guard` probe, reviewer scratch). Use this row (and `nestedBare`: `let s = 0; { let s = 10; { let s = 100; s += a } s += a } return s + a`, Node `nestedBare(1) = 1`, loud today) in the acceptance test. A cheap interim guard worth considering in the fix: `tsir-scope.ts` rejecting a `let` that rebinds an id already bound in the SAME statement list (JS forbids that redeclaration, so only splicing produces it).

