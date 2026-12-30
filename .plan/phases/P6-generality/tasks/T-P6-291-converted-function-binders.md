---
id: T-P6-291
title: "A function converted to a type with more parameters is a lambda whose binders have no type, and Lean does not elaborate where no use names them"
phase: P6
lane: translate
status: claimed
owner: obj-O6
claimed_at: 2026-12-30T11:51Z
size: S
priority: normal
depends_on: [T-P6-270]
human_gate: null
touches:
  - "packages/translate/test/recorded/**"
  - "vitest.config.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/test/converted-function-binders.test.ts"
  - "packages/translate/test/fixtures/converted-function-binders/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-291 — the binders of a converted function

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf190-impl-T-P6-270, from its probes. Older than that task. The whole module is lost, never a wrong value.

## Goal
A local function that is given a wider function type is emitted at a type Lean can elaborate, whatever uses its new name has.

## Why
```ts
type Unary = (n: number) => number
export function renamed(v: number): number { const f = (): number => 1; const g: Unary = f; return v }
export function stored(v: number): number {
  const f = (): number => 1
  const h = (): number => 2
  let g: Unary = f
  g = h
  return v
}
```

`renamed` is emitted as

```lean
let f : (Unit → TsLean.JsResult ε TsLean.JsNum) := (fun () => do …)
let g := (fun p_1 => f ())
```

and Lean stops with `Failed to infer type of binder p_1`. The conversion (`convert.ts`, `plan` of two function types) writes `fun p_1 =>` with no type. A local that holds a lambda which drops a parameter is ascribed since T-P6-177, but `g` holds a converted local, which `opensErrorType` leaves out: its error type is that of `f`. The type of a parameter is known to the conversion, whatever the uses are.

## Read first
- `packages/translate/src/convert.ts`: the plan of two function types (the three places that write `fun <names> =>`)
- `packages/translate/src/stmt.ts`: `leavesFunctionOpen`, `namesDropped`

## Instructions
1. Red first: the two functions above, the copy in a list, a map, a tuple and an option, a function with a rest parameter, a converted parameter and a converted result, each never called, and called.
2. Give each binder of a conversion its type where the conversion is written, not one ascription per place that reads it. Where the target type is not one Lean can name there, say so in the handoff.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/converted-function-binders.test.ts` → exit 0, red before the fix; each function gives Node's value in real Lean
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The error type of a stored function (T-P6-270).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
