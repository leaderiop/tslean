---
id: T-P6-336
title: "A call, with an argument, of a value that a type predicate claims is a function ends the extraction: `call of local l:x, which is not a function value`"
phase: P6
lane: front
status: done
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

### 2026-12-30T14:03Z · obj-O1-rev-430 · review → done (head 1e41b2136)
- **Did:** review of 2e10a9d79 and 1e41b2136 on 0dfbf8884, approved.
- **A write to a field of a union** is emitted only where nothing else ever holds the object, and only at the one variant the checker knows of there. All else keeps its refusal, so a wrong variant or an alias that would show the write has no way into the Lean.
- **Acceptance:** the first two criteria hold; the 7 mutants are the author's. Whole suites: in the gate.
- **Tree:** 1e41b2136, worktree /home/yopu/Project/Perso/tsl-O1-rev-448.
- **Probes, values:** 51 functions of my own that are emitted, each at 0, 1, 3 and -2: 204 of 204 values in real Lean are Node's.
  - Emitted: narrowed by the first assignment, by the tag (`if`, early `return`, `switch`, a boolean tag), three variants narrowed to one, loops with `break` and `continue`, after a call, in a closure with its own local, `try` and `finally`, an optional field, `null` and `undefined`, a record as the field, `+=`, `++`, `--`, `*=`, `&&=`, `||=`, `??=`, the value of an assignment, `u["f"]`, a write to the tag itself.
  - Refused at the function: an alias, the object in a list or a record or handed to a function, a write to the local in a closure, narrowed by `in` or by `typeof u.f`, two of three variants with the field at one type, a claimed or a cast variant, a write inside an expression, a parameter.
- **Probes, the walk:** 95 further programs, each a project of its own (constants, classes, getters, generators, loops over `u.f`, patterns, nested unions; calls of parameters, options, elements, constants, in closures, defaults and with `void`, generic and rest signatures). None that the checker accepts ends the extraction: the front end refuses many at their function, and each claimed call that reaches the translator is refused there. None reaches one of the errors that the table calls a fault of ours.
- **`analyze`** on the file of the values: no internal error. It walks the program after such a write is a new record, so it needs no `written`.
- **Commands:** the three test files of the task, `receiver-mutation`, `encode-flows`, `vitest-projects` and seven guards: 13 files, 1439 passed. The static steps of the gate: passed.
- **By the author, not repeated by me:** the mutants, all of `packages/tsir` and `packages/smt`, `gen-corpus-lean --check`, the 69 translator files.
- **Not run by me:** `pnpm check`, whole suites.
- **Limits:** a write to a field that two of three variants share at one type stays refused (`TSL-E314`), though its value would be plain. No wrong answer.
- **Recordings, regenerated artifacts, flakes, baseline-only:** one new recording, by the author; the rest none.
- **Valid for:** 1e41b2136, and a move of it whose `git range-diff` shows only equal patches.
