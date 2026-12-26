---
id: T-P6-234
title: "A concatenation of 300 parts is emitted and rejected by Lean (`maximum recursion depth`)"
phase: P6
lane: translate
status: in-progress
owner: wf182-impl-T-P6-234
claimed_at: 2026-12-26T00:21Z
size: S
priority: normal
depends_on: [T-P6-222]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/concatenation-of-many-parts.test.ts"
  - "packages/translate/test/fixtures/concatenation-of-many-parts/**"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/test/expression-chain-depth.test.ts"
  - "packages/translate/test/fixtures/expression-chain-depth/input.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-234 — a template of many parts is a term too deep for Lean's elaborator

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf179-impl-T-P6-222: finding F2 of its review. Loud: the whole module fails in Lean.

## Goal
A concatenation of any number of parts is Node's value in Lean, or a located refusal.

## Why
```ts
export function g(s: string): number {
  return `x${s}x${s}…`.length      // 300 parts
}
```
Lean answers `maximum recursion depth has been reached` and rejects the module. 250 parts pass and 300 fail (Lean 4.34.0, `maxRecDepth` 512); a module constant with such a template fails the same way. `expr.ts` nests the parts to the left, one `TsLean.JsString.append` per part, and Lean elaborates a term one level per nested argument. `funs.ts#elaborationDepth` counts the elements of a `do` block, not the depth of a term. A `s + s + …` chain does not reach it: the front end stops at 256 levels of source (`TSL-E006`), and a template is one level whatever its parts. Probed at 250 terms and accepted: `s + s`, `a && b`; at 600: the elements of an array.

## Read first
- `packages/translate/src/expr.ts`: the `strConcat` case
- `packages/translate/src/funs.ts`: `ELABORATION_BUDGET`, `elaborationDepth`

## Instructions
1. Find which other forms the front end reads as one level and the emission nests (a spread of many items, an object of many fields, a union of many tags). Record each red in Lean.
2. Prefer an emission whose depth does not grow with the parts to a refusal. A template of a few parts keeps its text (no corpus change).
3. If the emission changes, the run's count of the text a concatenation copies (`model-run.ts`, T-P6-222) follows it: amend `touches`.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/concatenation-of-many-parts.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for a function and a constant
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The text a constant reads (`TEXT_LIMIT`, `TEXT_BUDGET`): T-P6-222.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
