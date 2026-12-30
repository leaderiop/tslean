---
id: T-P6-336
title: "A call, with an argument, of a value that a type predicate claims is a function ends the extraction: `call of local l:x, which is not a function value`"
phase: P6
lane: front
status: claimed
owner: obj-O6
claimed_at: 2026-12-30T13:05Z
size: S
priority: critical-path
depends_on: [T-P6-251]
human_gate: null
touches:
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/test/flows.test.ts"
  - "packages/tsir/test/flows-call-sites.test.ts"
  - "packages/translate/test/call-of-a-claimed-function.test.ts"
  - "packages/translate/test/fixtures/call-of-a-claimed-function/**"
  - "fixtures/README.md"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/src/callback-arguments.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/translate/src/expr/call.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/changes/**"
  - "vitest.config.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-688
---

# T-P6-336 — a call of a claimed function

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf190-impl-T-P6-251, from its probes. No wrong value: the exception takes the whole project with it.

## Goal
A call of a place that holds no function, where a type predicate claims that it does, is a located refusal of the function that makes it, and the rest of the project is extracted.

## Why
```ts
interface Len { readonly length: number }
const isCallable = (x: Len): x is (n: number) => number => true
export function f(x: Len): number { return isCallable(x) ? x(1) : 0 }
const K: Len = { length: 3 }
export function g(): number { return isCallable(K) ? K(1) : 0 }
```

A function has a `length`, so the checker accepts the predicate. `Error: ts-lean internal error: call of local l:x, which is not a function value` is thrown by `Enumeration.parameter` (`packages/tsir/src/flows.ts`), called from `analyzeExactness` of the front end; for `g` it is `call of unknown function`, since `programFlowContext` gives a constant of such a type no signature. The walk looks for a parameter only for an argument, so `x()` passes. T-FLOW-15 took the two as cases no front end produces ("TypeScript rejects the call"): a type predicate produces them.

T-P6-251 refuses the call in the translator (`refuseKind`, the `call` case of `packages/translate/src/expr.ts`), with or without arguments. The flow walk has to get there.

## Read first
- `packages/tsir/src/flows.ts`: `callableOf`, `Enumeration.parameter`, `programFlowContext`
- `packages/tsir/test/flows-call-sites.test.ts`: the tests that pin the two errors
- The handoff log of T-P6-251

## Instructions
1. Red first: the module above, a call through an option and through a union of kinds (`boolean | Len`), a constant, a call with a spread.
2. An argument of such a call lands at no site, as for a callee whose type TSIR cannot see into. A callee that no declaration binds (`l:nowhere`, `v:input.ts#Nowhere`) stays an internal error.
3. Look for the other readers of a callee's declared type (`rg "call of" packages/*/src`).

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/call-of-a-claimed-function.test.ts packages/tsir/test/flows.test.ts packages/tsir/test/flows-call-sites.test.ts` → exit 0, the first red before the fix, the rest of the module elaborated by real Lean
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- An emission of the call.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T13:05Z · obj-O6 · plan amendment (PROTOCOL §6.3), on the coordinator's order
- The class, not the two messages: every `internal(...)` of the flow walk that a program the checker accepts can reach becomes a located refusal of the one function, and the rest of the project is extracted. What only a fault of ts-lean can reach stays an internal error. The handoff lists which is which.
- Before the rest of T-P6-273, since one such line costs a user the whole project.

### 2026-12-30T13:14Z · obj-O6 · plan amendment (PROTOCOL §6.3): CCR-EL-688 and the files of the class
- Two more ways into the same class were found by probes. A write to a field that the variants of a union have at different types (`let u: V = { k: "a", f: 1 }; u.f = n`) throws `record slot f has different types in the variants`; its type is that of the variant the checker knows. A call of a text, a number, a boolean or an `unknown` value that a predicate claims to be a function passes the walk once the walk does not throw, and was emitted: `expr/call.ts` refuses every callee that is no function.
