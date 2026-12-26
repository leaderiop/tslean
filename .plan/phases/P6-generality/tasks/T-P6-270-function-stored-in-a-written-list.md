---
id: T-P6-270
title: "A function stored in a list or a map that is written later is emitted with no error type, and Lean does not elaborate"
phase: P6
lane: translate
status: in-progress
owner: wf190-impl-T-P6-270
claimed_at: 2026-12-26T10:58:01Z
size: S
priority: normal
depends_on: [T-P6-225]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/open-functions.ts"
  - "packages/translate/test/function-stored-in-a-written-list.test.ts"
  - "packages/translate/test/fixtures/function-stored-in-a-written-list/**"
  - "vitest.config.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-270 — function stored in a list that is written later

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf183-rev-T-P6-225, from its probes. Older than that task: no type predicate is needed. The whole module is lost, never a wrong value.

## Goal
A local function put into a list or a map that is written later (`push`, `set`) is emitted at a type Lean can elaborate.

## Why
```ts
export function pushed(): number { const f = (n: number) => n + 1; const fs = [f]; fs.push(f); return fs.length }
export function entered(b: B): number { const f = (n: number) => b; const m = new Map([["k", f]]); m.set("j", f); return m.size }
```

`pushed` is emitted as

```lean
let f := (fun (n : TsLean.JsNum) => do …)
let mut fs := (TsLean.List.ofArray [f])
fs := (TsLean.Array.concat fs (TsLean.List.ofArray [f]))
```

Nothing names the error type of `f`, so Lean stops with `typeclass instance problem is stuck` or `don't know how to synthesize implicit argument`. The same function without the `push` is ascribed (`let f : (TsLean.JsNum → TsLean.JsResult ε …) := …`) and elaborates. So the store into the list appears to count as a use that fixes the type, while the list it goes into leaves the type open too.

## Read first
- `packages/translate/src/stmt.ts`: `leavesFunctionOpen`, `functionUses`, `usesFixResult`
- `packages/translate/src/open-functions.ts`: `opensErrorType`

## Instructions
1. Red first: the two functions above, `unshift`, an indexed write, `xs = [...xs, f]`, a tuple in a list, a function that throws, the store under an `if` and in a loop, and a list that is read and called afterwards.
2. A store into a local fixes the type of a function only where that local has a type that names it. Fix that rule once, not per method.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/function-stored-in-a-written-list.test.ts` → exit 0, red before the fix; each function gives Node's value in real Lean
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The error type of a function that only throws (T-P6-169).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
