---
id: T-P6-207
title: "`x?.[0]` on `T[] | null | undefined` is emitted as an `Option.bind` over a `TsLean.Nilable`, which Lean rejects"
phase: P6
lane: translate
status: in-progress
owner: wf175-impl-T-P6-207
claimed_at: 2026-12-25T11:51:37Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/test/optional-element-both-nils.test.ts"
  - "packages/translate/test/fixtures/optional-element-both-nils/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-207 — an optional element read of a value with both nils does not elaborate

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf172-impl-T-P6-203: found by the probe of that task, in plain code with no type predicate. Loud: the whole module fails in Lean.

## Goal
`x?.[i]` has an emission Lean accepts, with Node's value, for a receiver that may be `null` and `undefined`.

## Why
```ts
export function first(x: readonly string[] | null | undefined): string | undefined { return x?.[0] }
```
is emitted as `Option.bind x (fun present_1 => TsLean.Array.getIndex present_1 …)`, and `x` is a `TsLean.Nilable`: "Application type mismatch". The same for a string receiver, `x?.[0] ?? "z"` and `x?.[0] === undefined`. With one nil (`T | undefined`, `T | null`) it is right. The field chain `x?.f` already reads such a receiver through `TsLean.Nilable.val?` (T-P6-56).

## Read first
- `packages/translate/src/expr.ts`: the `index` form (`TsLean.Array.getIndex`, `TsLean.JsString.get`) and how the `field` form reads a `none: "both"` receiver (`TsLean.Nilable.val?`)
- Every other `?.` form: a call, a method, a map or plain-object key, a tuple member

## Instructions
1. Record the Lean error red: an array, a string, an array of options and of `unknown`, the value returned, under `??`, compared with `undefined` and `null`.
2. Read the receiver through one rule for every `?.` form, not a second copy for the index. Probe each other `?.` form at both nils, and cover each that fails.
3. Refuse, located, a form whose value would keep the two nils apart; never emit an ill-typed term.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/optional-element-both-nils.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for `null`, `undefined`, an empty and a filled receiver
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The reference run of a constant (T-P6-203).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
