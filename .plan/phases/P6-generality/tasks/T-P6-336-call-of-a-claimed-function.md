---
id: T-P6-336
title: "A call, with an argument, of a value that a type predicate claims is a function ends the extraction: `call of local l:x, which is not a function value`"
phase: P6
lane: front
status: review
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
- [x] `npx vitest run packages/translate/test/call-of-a-claimed-function.test.ts packages/tsir/test/flows.test.ts packages/tsir/test/flows-call-sites.test.ts` → exit 0, the first red before the fix, the rest of the module elaborated by real Lean
- [x] Hand-applied mutants of the changed rule are killed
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

### 2026-12-30T13:53Z · obj-O6 · claimed → review
- Did: no program that the checker accepts ends the walk of the flows with an internal error. Every `internal(...)` of `packages/tsir/src/flows.ts` was looked at, and those a program might reach were tried with 113 small programs and one of 48 calls:

  | Error of the walk | Who reaches it | Now |
  |---|---|---|
  | `call of local …, which is not a function value` | a program: a parameter, an option, one of a union of kinds, an element, with a spread, after an assertion, in a closure, where a predicate claims a function | no site; the call is refused at its function, `TSL-E500` |
  | `call of unknown function …` of a constant whose type is no function | a program: the same with a module constant, also in the initialiser of another | the same |
  | `record slot … has different types in the variants of …` | a program: `let u: V = { k: "a", f: 1 }; u.f = n` where another variant has `f` at another type (the write that T-P6-296 admits) | the site has the type of the variant the checker knows (`ProgramFlowContext.written`); the write is emitted |
  | `call of unknown local`, `call of unknown function` of an id that nothing declares, `assignment to unknown local` | a fault of ours: a user of a refused declaration is refused before the walk (`TSL-E217`) | internal error |
  | `record slot … not found`, `an assignment below a discriminant` | a fault of ours: every such write is refused before the walk (`TSL-E314`, `TSL-E201`, `TSL-E215`) | internal error |
  | the three of the role tables, `TSIR node reached at two flow positions` | a fault of ours | internal error |

  With the walk alone repaired, a call of a text, a number or a boolean that a predicate claims to be a function was emitted as Lean that does not elaborate: `emitCall` refuses every callee that is no function. Other readers of a callee's type: `analyze` gives `unknown` for each of these functions.
- Acceptance: the three test files of the task, and `receiver-mutation.test.ts` (the front end itself, since the Lean test reads a recording): exit 0. All of `packages/tsir` and `packages/smt` and the tests of flows, exactness, callbacks and written locals of the front end: 4231 passed and one red, whose expectation was the old rule (a constant that is no function has no signature); changed, and its file passes. `gen-corpus-lean.mjs --check`: 161 files byte-identical. 69 files of the translator on calls, claims, constants and narrowing: 710 tests, one red (the message for an `unknown` callee), repaired; the 29 of them on calls, claims and `unknown` again: 183 passed. Gate groups `static-steps`, `source-readers`, `guards`, `source-rows` green.
- Tree: f665967360801426fa7038fd3889b781aa7e4c6d; on 0dfbf8884
- Baseline-only: no
- Probes: 7 mutants, all killed (two of them only by the row in `receiver-mutation.test.ts`, which was added for them).
- Regenerated artifacts: one new recording
- Flakes: none
- Evidence: CCR-EL-688; EL-COMP-005 §6.1. No change of the format.
- Deviations: the third row of the table is emitted, where the order asked for a refusal at least.
- Open: nothing.
- Next: T-P6-273.
