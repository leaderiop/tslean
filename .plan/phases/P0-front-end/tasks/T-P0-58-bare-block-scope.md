---
id: T-P0-58
title: "A bare block `{ … }` is spliced into its parent: a `let` that shadows an outer local outlives the block (the TSIR and the emitted Lean return the inner value)"
phase: P0
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/lower-stmt.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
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
