---
id: T-P0-52
title: "A compound assignment in a `for` update crashes extraction instead of lowering or refusing"
phase: P0
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/lower-stmt.test.ts"
kpis: [TSL-S1]
adrs: []
evidence: []
---

# T-P0-52 — A compound assignment in a `for` update crashes extraction instead of lowering or refusing

## Goal

`for (let i = 0; i < n; i += 1) { … }` extracts: the update lowers exactly like the statement `i += 1` (assign + arithmetic), and `i++` in the update position lowers the same way instead of being refused with `TSL-E215`. No input makes `extractProgram` throw.

## Why

Found by T-PS-10 while building the SMT differential fixture (2026-09-29). With

```ts
export function f(n: number): number {
  for (let i = 0; i < 3; i += 1) { if (i === 1) return n }
  return 1
}
```

`extractProgram` **throws** `TypeError: node.getStart is not a function` (`span.ts:42`, from `lowerAssignment` ← `lowerExpressionStatement` ← `lowerForLoop`, `packages/front/src/lower/stmt.ts:468`): the for-update path hands `lowerAssignment` something that is not a node (a synthesized desugaring), so the whole program's extraction dies, not just this declaration. The same loop with `i = i + 1` extracts; with `i++` the declaration is refused `TSL-E215` ("postfix update desugars at statement level"), although the update clause is a statement position. `for (…; …; i++)` is the most common loop shape in real code, so it also costs coverage (TSL-C1) and SMT reach (TSL-C6).

## Read first

- `packages/front/src/lower/stmt.ts`: `lowerForLoop` (≈ line 468), `lowerExpressionStatement`, `lowerAssignment`
- `packages/front/src/lower/expr.ts`: `desugarCompoundAssignment`
- `packages/front/src/span.ts:42`

## Deliverables

- The for-update clause lowers `x += e`, `x -= e`, `x *= e`, `x++`, `x--`, `++x`, `--x` through the same statement-level desugaring as a standalone expression statement.
- Anything the update cannot lower is a located diagnostic on the declaration; `extractProgram` never throws on user input.
- Tests in `packages/front/test/lower-stmt.test.ts` for each update form, and one that asserts the crash shape above extracts.

## Acceptance criteria

- [ ] the function above extracts, its loop `update` is `[{ k: "assign", target: { k: "local", local: "l:i" }, value: <i + 1> }]`
- [ ] `i++` in the update position extracts the same TSIR
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · omp-smt · created
- Filed from T-PS-10 (not an SMT soundness issue: extraction crashes, so nothing reaches the analyzer). Repro: the snippet above in a fresh tsconfig project, `extractProgram(tsconfig, { repoRoot })`.
