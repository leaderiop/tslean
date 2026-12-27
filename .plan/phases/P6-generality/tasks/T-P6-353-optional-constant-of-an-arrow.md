---
id: T-P6-353
title: "A constant of an optional function type whose initialiser is an arrow (`const f: F | undefined = (n) => n + 1`) is emitted as a function, and Lean rejects every test or use of it as an optional value"
phase: P6
lane: front
status: claimed
owner: obj-O6
claimed_at: 2026-12-27T22:54:08Z
size: S
priority: normal
depends_on: [T-P6-259]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/translate/test/optional-constant-of-an-arrow.test.ts"
  - "packages/translate/test/fixtures/optional-constant-of-an-arrow/**"
  - "fixtures/README.md"
  - "packages/translate/test/recorded/**"
  - "vitest.config.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-353 — an optional constant whose initialiser is an arrow

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf190-rev-T-P6-259, from its review probes. Loud (the module does not elaborate), never a wrong value. The same with the sources before T-P6-259.

## Goal
A module constant declared at a type wider than a function keeps that type, whatever its initialiser is.

## Why
```ts
type F = (n: number) => number
const direct: F | undefined = (n) => n + 1
const use = (f: F | undefined): number => (f === undefined ? 0 : f(1))
export function tested(): number { return direct === undefined ? 0 : direct(4) } // `(direct).isNone`: Invalid field `isNone`
export function handed(): number { return use(direct) }                          // Application type mismatch
export function listed(): number { const fs: readonly (F | undefined)[] = [direct]; return fs.length } // the same
```

The front end lowers a constant whose initialiser is an arrow or a function expression to a function of the module, and its declared type is lost. A read of `direct` has the declared type, `F | undefined`, and the translator tests it as an `Option`; `def direct (n : JsNum)` is none. `F | null` and `F | null | undefined` fail the same way (`Nilable.isNull`), and so do `direct?.(4)` and `direct ? 1 : 0`. With a named function for initialiser (`const direct: F | undefined = five`) the constant stays one, and all of it works (T-P6-259).

Added 2026-12-26 by wf190-impl-T-P6-262, from its probes: the same loss for the result of a plain function type.
```ts
interface Opt { readonly v: number; readonly z?: number }
const mk: (n: number) => Opt = (n) => ({ v: n })
export function read(n: number): number { return mk(n).z ?? 0 } // refused by T-P6-262, `TSL-E500`; before it, Lean rejected the module
```
`mk` is lowered with the result inferred from its body, `{ v: number }`, and not `Opt`. A result that only converts (`number` where the constant says `number | undefined`, a variant where it says the union) is taken to the declared one by T-P6-262, at the call and at the read; one that would leave out an optional field is refused, as no analysis has looked at the returned value there. Lowered at the declared result, each `return` is a flow site of its own, and the exactness analysis answers.

## Read first
- `packages/front/src/lower/module.ts`: the lowering of a variable statement (the test of `SyntaxKind.ArrowFunction` on the initialiser)
- `packages/translate/src/expr.ts`: `optionRef`, `localType`, the `call` case

## Instructions
1. Red first: the forms above, each with `undefined`, `null` and both, a function expression, an initialiser in parentheses or under a cast, a constant of another module, an Effect computation.
2. Decide by the declared type of the constant, in one place. Its result is part of it: `read` above, with a literal, a named value whose type lacks the field (`TSL-E305`), and an arrow with an annotation of its own. A constant declared at a plain function type, or at none, stays a function of the module.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/optional-constant-of-an-arrow.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T22:54Z · obj-O6 · todo → claimed
- `packages/front/src/lower/module.ts` is named by other claimed tasks too (T-P6-303, 371, 382, 410, 413, 441). This one changes `lowerConstDeclarator` and the result in `lowerFunctionLikeBound` only.
