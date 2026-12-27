---
id: T-P6-262
title: "A module function that a type predicate claims gives another result is called with its result unchecked, and Lean rejects the module"
phase: P6
lane: translate
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-232, T-P6-259, T-P6-360]
human_gate: null
touches:
  - "packages/translate/src/expr/call.ts"
  - "packages/translate/src/expr/claims.ts"
  - "packages/translate/test/claimed-module-function.test.ts"
  - "packages/translate/test/fixtures/claimed-module-function/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-262 — the claimed result of a module function

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf182-rev-T-P6-232, from its review probes. Loud (the module does not elaborate), never a wrong value seen.

## Goal
The result a type predicate claims of a function is checked where it is called, whether the function is a local, a constant that holds one, or a module function (a constant whose initialiser is the arrow itself).

## Why
```ts
const numOf = (n: number): number | undefined => (n === 1 ? undefined : n)
const makesNum = (f: (n: number) => number | undefined): f is (n: number) => number => true
export function b(n: number): number { return makesNum(numOf) ? numOf(n) + 1 : 0 }
```

`b` is emitted as `let numOf_7 ← numOf n; TsLean.JsNum.add numOf_7 …`, and Lean rejects it: `numOf_7` is an `Option`. The same for a function that gives a record and is claimed to give a variant (`tagR(ofQ(1))`), and for the module constants that call either. `expr.ts#claimedResult` reads the declared type of the callee from `localType`, which knows the locals and the constants, not the functions of the program. A local or a constant (`const held: (n: number) => … = numOf`) is checked.

Added 2026-12-26 by wf185-impl-T-P6-255, also loud: a constant whose initialiser takes fewer parameters than its type says. With `const f: (xs: readonly unknown[]) => number = () => 3`, `takes(f)` is emitted as `takes f`, and Lean rejects the module, as `f` is a value and no function there. `mutation-expr-s02.test.ts` ("is not a thunk when the read's own function type takes a parameter") pins that text. The call `f([1])` is rejected in the same way.

## Read first
- `packages/translate/src/expr.ts`: `claimedResult`, `checksResult`, `localType`, `calleeParams`, the `call` case
- `packages/translate/src/model-run.ts`: `Run.callExpr`, which judges the result by `checksResult`, so it follows the fix
- `packages/translate/test/constant-false-tag-cast.test.ts`: `heldQ`, `resultClaim`

## Instructions
1. Red first: the function above in a function, in a constant and in a callback; a nil, a kind, a record that is claimed a variant, a list; a function of another module; a true claim beside each false one.
2. Take the declared result of the callee from its declaration, whatever kind of callee it is. A generic function's result is the instantiated one: a call whose type only instantiates it is not claimed.
3. Also probe the claimed parameters of a module function.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/claimed-module-function.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A claimed function passed on or named again, which is refused (`TSL-E500`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/call.ts`, `expr/claims.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.
