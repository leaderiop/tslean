---
id: T-P6-153
title: "A `Set` spread beside a `null` or `undefined` item emits Lean that does not build"
phase: P6
lane: translate
status: review
owner: wf153-impl-T-P6-153
claimed_at: 2026-12-25T02:46Z
size: S
priority: normal
depends_on: [T-P6-112]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "fixtures/README.md"
  - "packages/translate/test/set-spread-beside-a-nil.test.ts"
  - "packages/translate/test/fixtures/set-spread-beside-a-nil/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-153 — a `Set` spread in a list of optional values

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf147-rev-T-P6-112`.

## Goal
The items of a `Set` spread are converted to the element type of the literal, as the items of an array spread are, or the literal is refused.

## Why
Measured on `main` and on the branch of T-P6-112, whose diff does not touch it:

```ts
const s = new Set<number>([1])
const a = [...s, null]             // (number | null)[]
const b = [...s, null, undefined]  // (number | null | undefined)[]
```

The emission appends the `List JsNum` of the set to a `List (Option _)` (`List (Nilable _)` for both nils): "failed to synthesize instance of type class HAppend (List JsNum) (List (Option _))". The module does not build. Loud, never a wrong value. The same literal over an array (`[...xs, null]` with `xs: number[]`) builds, and so does `const l: readonly (number | null)[] = [...s]`.

## Read first
- The `array` case of `emitExpr` in `packages/translate/src/expr.ts` (a spread of kind `set` is emitted at the type of the set itself)

## Instructions
1. Record the failure red through the real compiler for `null`, `undefined` and both, with the spread first and last, at a declared slot and at an `unknown` slot.
2. Convert the listed values of the set to the element type of the literal through the one conversion point. A pair with no conversion is a located refusal.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/set-spread-beside-a-nil.test.ts` → exit 0: Node against the real Lean compiler
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- A `Map` spread.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T02:56Z · wf153-impl-T-P6-153 · in-progress → review
- Did: `setSpread` in `packages/translate/src/expr.ts` (new; called by the `array` case) converts the listed values of a set to the element type of the literal through `conversion`/`applyConversion`; a pair with no conversion is refused `TSL-E512` at the item's flow path. New test and fixture `set-spread-beside-a-nil`; provenance row in `fixtures/README.md`; one `SPAWNING_TESTS` entry in `vitest.config.ts`.
- Red first: with `expr.ts` of `main` and a first version of the fixture, Lean reports `HAppend (List JsNum) (List (Option _))`, `HAppend (List (Option _)) (List JsNum)` and the two `Nilable` forms (null, undefined and both; spread first and last). The declared and `unknown` slots were not isolated in that run (Lean stopped at 100 errors); the first mutant below leaves the values unconverted on the final fixture and is red.
- Acceptance:
  - `npx vitest run packages/translate/test/set-spread-beside-a-nil.test.ts` → exit 0, 3 passed (28 functions and 2 constants, Node against Lean)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `pnpm check`: deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs --touches-diff T-P6-153` → 0; `gen-tsir-goldens --check` → 0 (before the rebase; no input of it changed); `gen-loop-examples --check` → 0; check-steps 74-corpus-lean, 82-lean-seam, 84-translate-imports → 0
- Affected tests: 46 files (every `mutation-expr-s*`, the translate tests that mention a set spread, `tests/vitest-projects.test.ts`), `--maxWorkers=4` → exit 0, 1436 passed
- Tree: code commit bcf32c314, base 12806280d
- Baseline-only: no full check run (§9.2)
- Probes (implementer mutations, 4 run, 4 killed):
  - values appended without the conversion → "each one holds Node's value in the real Lean compiler"
  - a refused conversion falls back to the unconverted values → "a pair with no conversion is a located refusal"
  - the `set` branch dropped from the `array` case → both tests
  - the path of the flow site replaced by the fallback → "a pair with no conversion is a located refusal"
  - Not run: the fallback `"items"` itself. It only names the path of a refusal of a set the flow analysis has no site for; I know of no input that reaches it.
- Regenerated artifacts: unchanged
- Hub packages/translate/src/expr.ts: clean (no co-holder at the hand-off)
- Flakes: none
- Deviations: 1. The refusal is tested on a TSIR document whose element type the test replaces (`bigint`): I did not look for a source program that reaches it.
- Open: none
- Next: a set of nils (`Set<undefined>`) stays with T-P6-168.
