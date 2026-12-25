---
id: T-P6-209
title: "A constant read from a string-keyed plain object (`const B = A[\"q\"]`) is emitted and rejected by Lean"
phase: P6
lane: translate
status: in-progress
owner: wf176-impl-T-P6-209
claimed_at: 2026-12-25T12:26Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/model-run.ts"
  - "lean/TsLean/Map.lean"
  - "packages/translate/test/constant-from-plain-object.test.ts"
  - "packages/translate/test/fixtures/constant-from-plain-object/**"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/translation.ts"
  - "packages/translate/test/model-run.test.ts"
  - "packages/translate/test/model-run-forms.test.ts"
  - "packages/translate/test/mutation-model-run-exprs.test.ts"
  - "packages/translate/test/mutation-model-run-library.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-209 — a constant read from a string-keyed plain object does not elaborate

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf175-impl-T-P6-207: found by the probe of that task. Loud: the whole module fails in Lean.

## Goal
A module constant whose initialiser reads a string-keyed plain object is Node's value in Lean, or a located refusal.

## Why
```ts
export const A: Record<string, number> = { q: 2 }
export const B = A["q"]
```
`B` is emitted as the computation `TsLean.JsMap.ownGetM A "q"` with the proof `rfl` that it completes, and Lean rejects the `rfl` ("Application type mismatch"). The same for `A.q`, for an absent key, for a nil receiver type (`A?.["q"]`) and for a function that does the read (`const B = read(A)`). The reference run of the constant answers that it completes. A `Map#get` of the same content is right.

## Read first
- `lean/TsLean/Map.lean`: `ownGetM`, `isPrototypeKey`
- `packages/translate/src/model-run.ts`: `checkConstant`, `indexRead` and the read of a record field
- `packages/translate/src/funs.ts`: the emission of a constant with bindings

## Instructions
1. Record the Lean error red, for each form above, and find which definition `rfl` does not unfold.
2. Prefer a definition that evaluates (or a proof that needs no unfolding) to a refusal. If a refusal is all that is sound, `checkConstant` gives it, for every path that reaches `ownGetM`.
3. An existing theorem on `ownGetM` keeps its statement. A change under `lean/TsLean/` regenerates what PROTOCOL §7's generator map names.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/constant-from-plain-object.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for an own key, an absent key and a function that reads
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The `?.` forms on a receiver with both nils (T-P6-207).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
