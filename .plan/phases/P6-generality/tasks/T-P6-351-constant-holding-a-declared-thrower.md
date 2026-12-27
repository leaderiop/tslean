---
id: T-P6-351
title: "A constant that holds a function which throws a declared type (`const held = strict`) is emitted at another error type, and Lean rejects the module"
phase: P6
lane: translate
status: claimed
owner: obj-O6
claimed_at: 2026-12-27T20:55Z
size: S
priority: normal
depends_on: [T-P6-259, T-P6-360]
human_gate: null
touches:
  - "packages/translate/src/scope.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/expr/var.ts"
  - "packages/translate/src/effect.ts"
  - "packages/translate/test/constant-holding-a-declared-thrower.test.ts"
  - "packages/translate/test/fixtures/constant-holding-a-declared-thrower/**"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/expr/narrowing.ts"
  - "packages/translate/src/expr/call.ts"
  - "packages/translate/test/recorded/**"
  - "vitest.config.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-351 — a constant that holds a declared thrower

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf190-impl-T-P6-259, from its probes. Loud (the module does not elaborate), never a wrong value.

## Goal
A constant that holds a function with a declared thrown type is emitted at that type, or refused where it stands.

## Why
```ts
interface Bad { readonly code: number }
const strict = (n: number): number => {
  const bad: Bad = { code: n }
  if (n < 0) throw bad
  return n
}
const heldStrict: (n: number) => number = strict
```

`strict` is emitted `JsNum → JsResult Record_Bad JsNum`, and `heldStrict` at `JsNum → JsResult TslValue JsNum`: "Type mismatch". `scope.ts#declarationScope` gives a constant whose error type is fixed the opaque one, whatever the function it holds throws. `expr.ts#optionRef` and `effect.ts#effectCallLift` (T-P6-259) read the error type of a constant by the same rule and must follow.

## Read first
- `packages/translate/src/scope.ts`: `errorTypeOf`, `declarationScope`
- `packages/translate/src/program.ts`: `fixedError`

## Instructions
1. Red first: the constant above, one of an optional type, a list of two functions that throw different types, a call of the constant in a function, in a `try`, in a function that writes its parameter back and in an Effect computation.
2. One answer for the error type of a constant, read by the definition, by a reference that carries its type and by the lift of a call.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/constant-holding-a-declared-thrower.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/var.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.
