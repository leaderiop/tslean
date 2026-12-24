---
id: T-P6-133
title: "A local narrowed to its nil (`if (y !== null) …; return y`) is read at its declared type and emits ill-typed Lean"
phase: P6
lane: translate
status: in-progress
owner: wf147-impl-T-P6-133
claimed_at: 2026-12-24T22:14Z
size: S
priority: normal
depends_on: [T-P6-132]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/narrowed-to-nil.test.ts"
  - "packages/translate/test/fixtures/narrowed-to-nil/**"
  - "packages/translate/test/mutation-expr-s03.test.ts"
  - "packages/translate/test/mutation-expr-s07.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-133 — a value narrowed to `null` or `undefined`

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf142-rev-T-P6-131`, which met it in a review probe. No external is needed to reproduce it, and it fails for a value with one nil as well as with both.

## Goal
A read of a `T | null`, `T | undefined` or `T | null | undefined` local at a place where the checker narrows it to `null` or `undefined` emits Lean that compiles, or is refused.

## Why
Extracted with no diagnostic, emitted with no refusal and rejected by Lean ("`y` has type `Option JsNum` but is expected to have type `Unit`", or `Nilable JsNum`):

```ts
export function oneNull(y: number | null): null { if (y !== null) throw new Error("x"); return y }
export function retUndef(y: number | null | undefined): undefined { if (y !== undefined) throw new Error("x"); return y }
export function argNull(x: (number | null)[], y: number | null): boolean { if (y !== null) return false; return x.includes(y) }
```

The TSIR reads the variable with `type: null` (or `undef`), and the emitter writes the variable itself, whose Lean type is the declared option. The failure is loud, never a wrong value. A read whose expected type is an option compiles (`return y` at `number | null` emits `none`).

## Read first
- `conversion` in `packages/translate/src/convert.ts`, and the emission of a `var` read in `packages/translate/src/expr.ts`; T-P6-56, T-P6-131, T-P6-132

## Instructions
1. Record the failures red through the real compiler: a return, an external argument and a program-call argument, for one nil and for both.
2. Emit `()` for the narrowed read where a `Unit` is expected, with a model failure if the value is not that nil, as the unwraps of a narrowed payload do.
3. An external takes the nil from the narrowed type (`Unit /- null -/` or `Unit`, T-P6-131): keep it.
4. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/narrowed-to-nil.test.ts` → exit 0: Node-vs-Lean rows for the three probes
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- An assertion that removes both nils (T-P6-132).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
