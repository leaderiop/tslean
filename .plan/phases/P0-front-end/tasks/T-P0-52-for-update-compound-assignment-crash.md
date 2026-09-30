---
id: T-P0-52
title: "A compound assignment in a `for` update crashes extraction instead of lowering or refusing"
phase: P0
lane: front
status: in-progress
owner: omp-front-58
claimed_at: 2026-09-30T14:50Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/lower-containment.test.ts"
  - "packages/front/test/lower-stmt.test.ts"
  - "packages/front/test/fixtures/**"
  - "packages/translate/test/fixtures/loops/input.ts"
  - "packages/translate/test/loops.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/fixtures/oracle/**"
kpis: [TSL-S1, TSL-C1]
adrs: []
evidence: []
ccr: CCR-EL-164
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

## Scope added at the T-P2-32 merge (from the dropped duplicate T-P0-55)

T-P0-55 (filed by omp-translate-32 during T-P2-32) described the same crash; it is dropped as a duplicate and its extra findings belong here:

1. **Statement-level `k++;` / `k--;` / `++k;` / `--k;`** are refused `TSL-E215` too (not only in the `for` update): lower them like `k = k ± 1`. Update expressions at VALUE position (`a[i++]`) stay `TSL-E215`.
2. **Label stack.** `LabelState.loopStack` is pushed only by `lowerForLoop` (never popped there) and popped by `lowerLabeled` for every labelled loop (`while`, `do…while`, `for…of` never push), so `outer: while (c) { for (…) {…} continue outer }` is refused `TSL-E237` although `outer` is the innermost loop at the `continue`. Push/pop symmetrically for every loop kind.
3. **`TSL-E237` / `TSL-E235` and the amended ADR-EL-010.** The translator now carries `break`/`continue` of any enclosing loop and `return` across loops and `try` (`TsLean.Loop.run` outcomes; ADR-EL-010 amendment approved by the owner 2026-09-30). Decide, and record in EL-COMP-008 under a CCR, whether `TSL-E237` (`continue outer` from a nested loop — the T-P2-32 reviewer probe `deepBreak`/`ofContinue` hit it) is retired. Reviewer finding (T-P2-32 review probe): a `switch` case that ends in `continue`, `break L` or `continue L` is refused `TSL-E235` ("fall-through") although it cannot fall through — treat those as case terminators like `break`/`return`/`throw`.
4. Once a `for (let i = 0; i < n; i++)` extracts, add Node-checked rows for it (and for a `continue outer`/`case …: continue` shape if item 3 admits them) to the T-P2-32 loop fixture (`packages/translate/test/fixtures/loops/input.ts`, `loops.test.ts`).

Acceptance (added): the three probes of item 1–3 extract (`status: extracted`, no `TypeError`), `pnpm vitest run packages/front/test/lower-stmt.test.ts packages/translate/test/loops.test.ts` passes.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · omp-smt · created
- Filed from T-PS-10 (not an SMT soundness issue: extraction crashes, so nothing reaches the analyzer). Repro: the snippet above in a fresh tsconfig project, `extractProgram(tsconfig, { repoRoot })`.

### 2026-09-30 · omp-reviewer · scope extended
- Merged T-P0-55's extra findings (statement-level `x++`, the label stack, the `TSL-E237` decision, the loop-fixture row) and the T-P2-32 review's `TSL-E235` finding into this task; T-P0-55 is `dropped` (duplicate). Size S → M; touches extended accordingly (the loop fixture, EL-COMP-008 + spec/README for the CCR if a code changes meaning).

