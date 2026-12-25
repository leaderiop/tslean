---
id: T-P6-163
title: "An array of nils or a function returning only a nil leaves a local's Lean type open"
phase: P6
lane: translate
status: claimed
owner: wf155-impl-T-P6-163
claimed_at: 2026-12-25T00:56Z
size: S
priority: normal
depends_on: [T-P6-156]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/nil-container-local.test.ts"
  - "packages/translate/test/fixtures/nil-container-local/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-163 — a local whose initialiser holds only nils inside an array or a function result

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf152-impl-T-P6-156`.

## Goal
A local initialised with an array whose elements, or a function whose result, is only the nil, or with a conditional between two nils, is emitted at its declared type.

## Why
Extracted and emitted with no refusal, rejected by Lean ("failed to infer `let` declaration type"). Loud, never a wrong value. T-P6-156 ascribes a local whose emitted value is itself a bare nil; here the nil is inside the value:

```ts
export function arr(v: number): number { const xs: (number | undefined)[] = [undefined]; return xs.length + v }
export function lam(): boolean { const f: () => number | undefined = () => undefined; return f() === undefined }
export function lam2(): boolean { const f = (): number | undefined => undefined; return f() === undefined }
// found by the review of T-P6-156: `let x := (if … then TsLean.Nilable.undef else TsLean.Nilable.null)`
export function mixed(v: number): boolean { const x: number | null | undefined = v > 1 ? undefined : null; return x === undefined }
```

The emissions are `let xs := (_root_.List.map (fun x => none) …)` and `let f := (fun () => do … none)`: no read of the local names the payload type.

## Read first
- The `let` case of `emitStmt` in `packages/translate/src/stmt.ts` (T-P6-156), `plan` in `packages/translate/src/convert.ts`

## Instructions
1. Record the failures red through the real compiler, for `undefined` and for `null`.
2. Ascribe the declared type where the initialiser holds only nils in an array, a function result or the branches of a conditional. A local whose type is fixed keeps its text.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/nil-container-local.test.ts` → exit 0: Node against the real Lean compiler
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- A value that is itself a nil (T-P6-156).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
