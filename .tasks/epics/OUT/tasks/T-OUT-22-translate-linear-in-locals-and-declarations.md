---
id: T-OUT-22
title: "translate() is linear in the locals of a function and in the declarations of a module (name binding and reserved-name sets stop copying)"
phase: OUT
lane: translate
status: in-progress
owner: wf4-impl-T-OUT-22
claimed_at: 2026-11-29T17:47:50Z
size: M
priority: normal
depends_on: [T-OUT-21]
human_gate: null
touches:
  - "packages/translate/src/scoped-names.ts"
  - "packages/translate/src/lean-names.ts"
  - "packages/translate/test/scale-translate.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05]
findings: [C10.19]
fulfils: []
relates: [T-CHK-16, T-CHK-45, T-OUT-21]
---

# T-OUT-22 — translate() is linear in the locals of a function and the declarations of a module

> **Filed 2026-10-11 under PROTOCOL 6.5** from the T-CHK-16 review (`[review-chk16]`), after the reviewer saw a 1e5-`const` function not finish in 240 s and a refused 1e4-member class take 47 s. Re-measured here: the cause is the translator, not the native checker. Performance only: no output changes.

## Goal
`translate(modules)` takes time linear in the number of locals of a function and in the number of declarations of a module: 20,000 `const`s in one function translate in a few seconds (today 32 s), and a module of 5,000 class methods in a few seconds (today 17 s).

## Why
Measured on `main` (throwaway probes under a machine load of 40 to 77, so read the ratios, not the seconds). `extractProgram` (front plus native checker) on one function of N independent `const aI = I` is roughly linear: 2,000 locals 1.1 s, 10,000 2.7 s, 20,000 4.1 s, 100,000 67 s (finished). `translate()` on the same program is quadratic (about 4x per doubling): 2,000 0.25 s, 5,000 1.4 s, 10,000 5.8 s, 20,000 31.9 s. Two independent causes, found by CPU profile:
1. **Locals.** `bind` in `packages/translate/src/scoped-names.ts` (:80) runs once per binding and does `new Set(env.values())` and `new Map(env)`, a full copy of the function's environment per local: O(locals squared) per function (6.7 s of 12 s self time at 10,000 locals).
2. **Declarations.** `declarationNames` in `packages/translate/src/lean-names.ts` (:247, called per declaration from `forDeclaration`, :443 and :447) re-runs `declLeanName` (hence `mangleIdent` and `isPlainLeanIdent`, `names.ts`) over EVERY function, constant and type of the module for each declaration it emits: O(declarations squared) per module. A class of N methods lowers to N module functions: 1,000 methods 0.55 s, 2,500 3.2 s, 5,000 17 s (7.2 s in `isPlainLeanIdent`, 3.3 s in `declarationNames`, 1.5 s in `declLeanName`); the reviewer's 1e4-member class, 47 s, is this.

Real programs are far below the cost (qadi, read-only census of `packages/`: 395 files, at most 28 locals in one function, 15 in the core). The point is that input size must not be a way to hang the toolchain; T-CHK-16 made syntax depth a located refusal and T-CHK-45 made lowering linear, and this closes the translator half.

## Findings addressed
- C10.19: closed by Deliverables 1 and 2.

## Decision
- D-05: the translator owns the names it emits (`DeclarationScope`); how it computes them is its own business, and the emitted text must not change.

## Read first
- `packages/translate/src/scoped-names.ts` (`bind`, `walks`, the callers at :54, :124, :145, :163, :250), `packages/translate/src/lean-names.ts` (`declarationNames`, `reservingFresh`, `forDeclaration`), `packages/translate/src/names.ts` (`isPlainLeanIdent`).

## Deliverables
1. `bind` is O(1) amortised per local: the environment is a persistent structure (or a scope chain with a per-function taken-name set that a scope exit rolls back), so no binding copies the map. The renaming rule is unchanged, including the hidden-outer-binding rule (`\u0000` keys) and the `${base}#0` / trailing-`0` spelling; pin it with the existing name-capture and name-collision tests untouched.
2. `declarationNames` computes the module's own part (functions, constants, types) once per module and `forDeclaration` unions it with the declaration's own source names; `reservingFresh` does not rebuild a prefix set of the whole module per declaration (build the module's prefix set once, add the declaration's).
3. `packages/translate/test/scale-translate.test.ts`: generated cases (linear generation, nothing committed in bulk) of 20,000 locals in one function and 5,000 methods of one class (and 5,000 top-level functions), each translated within a stated generous budget, asserted on a ratio between a size and half of it (not only an absolute time, which the loaded gate would flake).
4. Only if a persistent environment cannot reach linear (record the measurement in the handoff): a locals-per-function bound in the style of `packages/front/src/nesting.ts` (`MAX_SYNTAX_DEPTH`, TSL-E006), refusing the function with a located TSL-E code. Pick the bound from a census of `../qadi` (read-only; today 28 locals per function at most) with at least 100x headroom. Not the default.

## Acceptance criteria
- [ ] 20,000 locals in one function translate in under 10 s on a loaded machine, and the 10,000 to 20,000 ratio is under 3 (`scale-translate.test.ts`); the mutation "copy the environment per binding" fails it.
- [ ] 5,000 methods of one class translate in under 10 s, ratio under 3; the mutation "recompute the module's names per declaration" fails it.
- [ ] Goldens, corpus and digest regenerate byte-identical (no output changes), D-11 order (TSIR goldens, Lean corpus, digest).
- [ ] Mutation proof, KILLED/SURVIVED, at least 10.
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- The renamed ids must stay identical: a scope that forgets a hidden outer binding re-uses a name Lean still holds (`let mut` shadowing error, T-P0-58).
- The whole 1e5-local figure also depends on the Lean side (a 100-statement body is a Lean recursion-depth error today, T-OUT-21); this task is about the translator's own time.

## Out of scope
- Lean's elaboration of long bodies (T-OUT-21) and deep expressions (T-OUT-23).
- Slow but correct linear costs (1e5 statements 98 s, 1e6 array elements 72 s through `extractProgram`): not a defect of this task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
