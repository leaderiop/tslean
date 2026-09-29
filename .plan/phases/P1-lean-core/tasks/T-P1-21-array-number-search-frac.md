---
id: T-P1-21
title: "Array includes/indexOf over numbers: erased fractional values compare equal (silently wrong meaning)"
phase: P1
lane: lean
status: claimed
owner: omp-lean-21
claimed_at: 2026-09-29T13:37Z
size: M
priority: critical-path
depends_on: [T-P0-30]
human_gate: null
touches:
  - "lean/TsLean/Array.lean"
  - "lean/TsLean/Map.lean"
  - "lean/TsLean/Tests/Array.lean"
  - "lean/TsLean/Tests/GridArray.lean"
  - "scripts/grids/array.mjs"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/**"
  - "spec/components/014-jsarray-semantics.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-149
---

# T-P1-21 — Array includes/indexOf over numbers: erased fractional values compare equal

> **Status:** `todo` · **Size:** M · **Lane:** lean · **Priority:** critical-path
> **Depends on:** T-P0-30

## Goal

`Array.prototype.includes` / `indexOf` / `lastIndexOf` over `number` elements must never answer from the erased payload of two finite non-integers. Follow `JsNum.strictEq`: two `frac` operands are a model failure (`nonIntegral`), not "equal".

## Why (probed 2026-09-29 by the T-P0-35 reviewer): SILENT WRONG MEANING, reachable today

`TsLean.Array.sameValueZeroNum` and `strictNum` end in `a == b` on `JsNum`, and `JsNum.frac` (every finite non-integer, value erased) is `frac == frac`. T-P0-30 emits both rows for number elements. Probe (extract + real Lean `#eval`, emitted `incFrac`/`idxFrac`/`incFracArg`):

```ts
export const incFrac = (): boolean => [0.5].includes(0.7)   // JS false
export const idxFrac = (): number => [0.5].indexOf(0.7)     // JS -1
export const incFracArg = (xs: number[], x: number): boolean => xs.includes(x)
```

Lean: `incFrac` = `some (Except.ok true)`, `idxFrac` = `some (Except.ok (JsNum.int 0))`, `incFracArg [.frac] .frac` = `true`. Same hazard for `lastIndexOf` and the `JsKey`/`Map` key paths in `lean/TsLean/Map.lean` that use `sameValueZeroNum`. No corpus function is affected today (TsLeanCorpus census); any user code that searches an array of non-integers is.

## Deliverables

- lean: fallible element equalities (`sameValueZeroNumM`, `strictNumM : JsNum → JsNum → JsResult ε Bool`, `frac`/`frac` fails `nonIntegral`, NaN/zero/infinity cases unchanged) and monadic `includesM`/`indexOfM`/`lastIndexOfM`; keep or deprecate the pure forms with a docstring that they must not be used for `number` elements. Grids (`scripts/grids/array.mjs`) regenerated; a `#guard` for `[frac].includes(frac)` failing.
- translate: the number-element rows use the monadic forms; every other element type is unchanged (opaque external).
- Map/Set key equality in `Map.lean`: same treatment or a documented refusal of number keys that may be fractional.
- spec 014 §5/§6.3 updated with a CCR; `check-plan`/registries/links/ccr gates.
- Merged proofs that mention the pure forms are listed and re-proved (statement diff recorded).

## Acceptance criteria

- [ ] the three probes above no longer answer a Boolean/index for erased fractional operands (fail `nonIntegral`); integral, NaN, +-0, infinity rows unchanged (Node-derived grids)
- [ ] `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests`, `node scripts/check-lean-axioms.mjs` for the three libraries, spec gates, `pnpm check` exit 0

## Out of scope

- Object-typed membership (TSL-E304, T-P3-08).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · omp-reviewer · created (finding of the T-P0-35 review)
- Evidence: probe above (translate test harness, real Lean `#eval`); `lean/TsLean/Array.lean:91-102`, `lean/TsLean/Num.lean` (`strictEq`).
