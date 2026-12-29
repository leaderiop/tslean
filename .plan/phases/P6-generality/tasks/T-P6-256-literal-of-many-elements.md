---
id: T-P6-256
title: "A list literal of some 1000 to 3000 elements is emitted and rejected by Lean (`maximum recursion depth`)"
phase: P6
lane: translate
status: claimed
owner: obj-O6
claimed_at: 2026-12-29T17:36Z
size: S
priority: normal
depends_on: [T-P6-227, T-P6-360]
human_gate: null
touches:
  - "lean/TsLean/List.lean"
  - "packages/translate/src/builders.ts"
  - "packages/translate/src/effect.ts"
  - "packages/translate/src/expr/array.ts"
  - "packages/translate/src/expr/ext-call.ts"
  - "packages/translate/src/expr/lib-call.ts"
  - "packages/translate/src/expr/rebinding.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/literal-size.ts"
  - "packages/translate/src/model-run/questions.ts"
  - "packages/translate/src/scope.ts"
  - "packages/translate/test/constant-kernel-budget.test.ts"
  - "packages/translate/test/fixtures/constant-kernel-budget/**"
  - "packages/translate/test/fixtures/literal-of-many-elements/**"
  - "packages/translate/test/literal-of-many-elements.test.ts"
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/splice-rebinding.test.ts"
  - "fixtures/README.md"
  - "spec/changes/CCR-EL-643.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "vitest.config.ts"
  - "tests/import-layers-translate.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-643
---

# T-P6-256 — a long list literal is a term too deep for Lean

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf181-impl-T-P6-227, from its probes. Loud: the whole module fails in Lean.

## Goal
A list or object literal of any size is Node's value in Lean, or a located refusal.

## Why
Two recursions of Lean run along a list literal, each measured on Lean 4.34.0 with `maxRecDepth` 512:

| Where | Elements | Passes | Fails |
|---|---|---|---|
| a constant that is a pure term | numbers | 2000 | 3000, elaborator |
| the same | lists of one number | not measured below 3000 | 3000, code generator |
| a constant with a computation | numbers | 1500 | 1600, elaborator |
| the same | lists of 1 number | 1100 | 1200, code generator |
| the same | lists of 2, 4, 10 numbers | 900, 800, 500 | 1000, 890, 600, code generator |

The draft of T-P6-227 refuses the constant with a computation (`LITERAL_DEPTH`, `LITERAL_WEIGHT` in `funs.ts`). The pure constant is still emitted and rejected. A literal in a function body was not probed.

## Read first
- `packages/translate/src/expr.ts`: the `array` case; `packages/translate/src/print.ts`: `jsStringTerm`, which writes a long text in pieces for the same reason
- `packages/translate/src/funs.ts`: `emitConstant`, `literalDepth`, `literalWeight`

## Instructions
1. Record the pure constant and the function body red in Lean, with numbers, texts, pairs and records.
2. Prefer an emission Lean takes at any size (pieces, each a definition of its own or appended) to a limit. If a limit stays, it holds for every declaration, and the refusal is located.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/literal-of-many-elements.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rules are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A concatenation of many parts (T-P6-234).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/array.ts`, `expr/flat-chains.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-29T17:36Z · obj-O6 · todo → claimed
- Claimed on the coordinator's order. Branch `tsl/T-P6-256` on `main`.

### 2026-12-29T18:14Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches` follow the change: the size of the literals has a module of its own (`literal-size.ts`), the scope says whether a declaration's lists are cut, the library has `TsLean.List.ofPieces`. `expr/flat-chains.ts` is not needed. `CCR-EL-643` is reserved: EL-COMP-008 names the old limit.

### 2026-12-29T19:07Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches` += `tests/import-layers-translate.test.ts`: the new module `literal-size.ts` needs a layer (`text`: it imports nothing of the translator).

### 2026-12-29T19:28Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches` += `builders.ts`, `effect.ts`, `facade.ts`, `expr/lib-call.ts`, `expr/rebinding.ts` and `splice-rebinding.test.ts`: the review found that the arguments of `push`, `unshift` and `splice` are a list too, and by the same look those of `Math.max`, `Math.min` and of a port operation with a rest parameter.

### 2026-12-29T23:35Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches` += `packages/translate/src/expr/ext-call.ts`: the arguments of a call to a library function count in the limit too, and that module writes them.
